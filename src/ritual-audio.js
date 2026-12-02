export function createRitualAudio() {
  let enabled=true, cue='quiet', frame, synth, synthOutput;
  const volume=.078;
  let aurora;

  function sync(sceneChanged=false) {
    cancelAnimationFrame(frame);
    const target=enabled && cue!=='quiet' ? volume : 0;
    if (target) prepareAurora();
    if (!aurora) return;
    const from=aurora.volume;
    const dip=sceneChanged && target>0 && from>0;
    const fadeOut=target===0 ? 420 : dip ? 360 : 0;
    const fadeIn=target===0 ? 0 : 1100;
    const start=performance.now();
    const tick=now=>{
      const elapsed=now-start;
      if (elapsed<fadeOut) aurora.volume=from*(1-elapsed/fadeOut);
      else {
        const t=fadeIn ? Math.min(1,(elapsed-fadeOut)/fadeIn) : 1;
        const initial=fadeOut ? 0 : from;
        aurora.volume=initial+(target-initial)*t;
      }
      if (elapsed<fadeOut+fadeIn) frame=requestAnimationFrame(tick);
      else if (!target) aurora.pause();
    };
    frame=requestAnimationFrame(tick);
  }

  function unlockSynth() {
    if (typeof AudioContext!=='function') return;
    try {
      synth ??= new AudioContext();
      if (!synthOutput) {
        synthOutput=synth.createGain();
        synthOutput.gain.value=.46;
        synthOutput.connect(synth.destination);
      }
      if (synth.state!=='running') void synth.resume().catch(()=>{});
    } catch {
      // The audio element controls remain usable without a synthesis context.
    }
  }

  function prepareAurora() {
    if (!enabled) return;
    if (!aurora) {
      aurora=new Audio(new URL('../public/assets/audio/aurora.mp3',import.meta.url));
      aurora.loop=true;
      aurora.volume=0;
    }
    if (aurora.paused) void aurora.play().catch(()=>{});
  }

  return {
    setCue(next) {
      if (next===cue && next!=='quiet') return;
      cue=next;
      sync(true);
    },
    prepareHome() {
      if (!enabled || cue!=='quiet') return;
      prepareAurora();
    },
    toggle() {
      enabled=!enabled;
      if (enabled) unlockSynth();
      if (synthOutput) synthOutput.gain.setTargetAtTime(enabled ? .46 : 0,synth.currentTime,.025);
      sync();
      return enabled;
    },
    prayerStroke(index) {
      if (!enabled || synth?.state!=='running') return;
      const now=synth.currentTime;
      const opening=synth.createGain();
      const filter=synth.createBiquadFilter();
      filter.type='lowpass';
      filter.frequency.value=650;
      opening.connect(filter).connect(synthOutput);
      opening.gain.setValueAtTime(.0001,now);
      opening.gain.exponentialRampToValueAtTime(.095,now+.13);
      opening.gain.exponentialRampToValueAtTime(.0001,now+1.5);
      const root=[55,65.406,73.416,65.406][index%4];
      for (const [multiple,volume] of [[1,.66],[2,.23],[3,.11],[4,.08]]) {
        const oscillator=synth.createOscillator();
        const voice=synth.createGain();
        oscillator.frequency.value=root*multiple;
        oscillator.detune.value=multiple%2===0 ? 3 : -3;
        voice.gain.value=volume;
        oscillator.connect(voice).connect(opening);
        oscillator.start(now);
        oscillator.stop(now+1.5);
      }
    },
    activate() {
      if (!enabled) return;
      // Direct links to the life list may require user activation before music can play.
      if (cue!=='quiet') prepareAurora();
      unlockSynth();
    }
  };
}
