import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { chunkWords, speechSupported, speakWords } from '../lib/speech.js';

/**
 * Reads one lesson section at a time, with pause and resume.
 *
 * start(id, steps, label) reads a section (stopping any other). Each step is
 * { text, pause?, before? }: it waits `pause` ms, calls `before()` (e.g. to
 * open an answer), then speaks `text`. Text is spoken a sentence at a time so
 * that pause() can stop the voice and resume() can pick up at the start of the
 * sentence it was on. This works the same in every browser, unlike
 * speechSynthesis.pause(), which some browsers ignore.
 */
export default function useSectionReader() {
  const supported = useMemo(() => speechSupported(), []);
  const [activeId, setActiveId] = useState(null);
  const [label, setLabel] = useState('');
  const [paused, setPaused] = useState(false);

  // Mutable playback state, so speech callbacks always see the latest values.
  const play = useRef(null); // { steps, step, part, startedStep, run }
  const halt = useRef(() => {}); // stops whatever is speaking or waiting now

  const silence = useCallback(() => {
    halt.current();
    halt.current = () => {};
  }, []);

  const finish = useCallback(() => {
    silence();
    play.current = null;
    setActiveId(null);
    setPaused(false);
    setLabel('');
  }, [silence]);

  const playFrom = useCallback(
    (resuming) => {
      const p = play.current;
      if (!p) return;
      const run = p.run;
      const step = p.steps[p.step];
      if (!step) {
        finish();
        return;
      }

      let timer = null;
      let stopSpeech = null;
      let cancelled = false;
      halt.current = () => {
        cancelled = true;
        clearTimeout(timer);
        if (stopSpeech) stopSpeech();
        else window.speechSynthesis.cancel();
      };

      const speakPart = () => {
        if (cancelled || play.current?.run !== run) return;
        if (p.startedStep !== p.step) {
          p.startedStep = p.step;
          step.before?.();
        }
        const words = step.parts[p.part]?.split(/\s+/) ?? [];
        stopSpeech = speakWords(words, {
          onEnd: () => {
            if (cancelled || play.current?.run !== run) return;
            p.part += 1;
            if (p.part >= step.parts.length) {
              p.step += 1;
              p.part = 0;
            }
            playFrom(false);
          },
        });
      };

      const wait = !resuming && p.part === 0 ? step.pause ?? 0 : 0;
      if (wait) timer = setTimeout(speakPart, wait);
      else speakPart();
    },
    [finish],
  );

  const start = useCallback(
    (id, steps, name = '') => {
      silence();
      play.current = {
        steps: steps.map((s) => ({
          ...s,
          parts: chunkWords(s.text.split(/\s+/).filter(Boolean)).map((c) => c.text),
        })),
        step: 0,
        part: 0,
        startedStep: -1,
        run: (play.current?.run ?? 0) + 1,
      };
      setActiveId(id);
      setLabel(name);
      setPaused(false);
      playFrom(false);
    },
    [playFrom, silence],
  );

  const pause = useCallback(() => {
    if (!play.current) return;
    silence();
    play.current.run += 1;
    setPaused(true);
  }, [silence]);

  const resume = useCallback(() => {
    if (!play.current) return;
    play.current.run += 1;
    setPaused(false);
    playFrom(true);
  }, [playFrom]);

  // Leaving the page stops reading.
  useEffect(() => () => halt.current(), []);

  return { supported, activeId, label, paused, start, pause, resume, stop: finish };
}
