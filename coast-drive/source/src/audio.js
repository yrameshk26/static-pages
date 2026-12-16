// Relative pulse strengths at the tailpipe over two crank revolutions. The
// cross-plane eight fires twice on one bank in places, unlike the even ten.
const motors = {
  'Veloce R': { pulses: [1, .28, .88, .21, 1, .33, .92, .24, .83, .31], tone: 1.24 },
  'Sora GT':  { pulses: [1, .66, .85, .72, .93, .6], tone: .93 },
  'Havoc V8': { pulses: [1, .16, .92, .81, .22, .98, .14, .25], tone: .64 },
  'Koda RS':  { pulses: [1, .42, .74, .55], tone: 1.06 },
}
const unit = x => Math.min(1, Math.max(0, x))

// Sum the pressure pulses in the frequency domain. Web Audio bandlimits the
// resulting wavetable as RPM rises. Normalize by energy, not by cylinder count.
function firingWave(ctx, pulses, intake = false) {
  const re = new Float32Array(97), im = new Float32Array(97)
  let energy = 0
  for (let h = 1; h < re.length; h++) {
    const order = h / pulses.length
    for (const [i, strength] of pulses.entries()) {
      // Unequal header lengths spread out the exhaust arrivals. The shorter
      // intake runners give a brighter, more regular pulse train.
      const delay = intake ? .28 : (1 - strength) * .19
      const angle = 2 * Math.PI * order * (i + delay)
      const level = (intake ? 1.2 - .6 * strength : strength) / (1 + (order / (intake ? 4 : 2)) ** 2)
      re[h] += level * Math.cos(angle)
      im[h] += level * Math.sin(angle)
    }
    energy += (re[h] ** 2 + im[h] ** 2) / 2
  }
  const scale = 1 / Math.sqrt(energy)
  for (let h = 1; h < re.length; h++) {
    re[h] *= scale
    im[h] *= scale
  }
  return ctx.createPeriodicWave(re, im, { disableNormalization: true })
}

export function engine() {
  const ctx = new AudioContext()
  function gain(out, level = 0) {
    const node = ctx.createGain()
    node.gain.value = level
    node.connect(out)
    return node
  }
  function filter(out, type, hz, q) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = hz
    node.Q.value = q
    node.connect(out)
    return node
  }
  function oscillator(out) {
    const node = ctx.createOscillator()
    node.frequency.value = 8
    node.connect(out)
    node.start()
    return node
  }

  // The mute gate is last so it also silences compressor release and impacts.
  const master = gain(ctx.destination)
  const mix = ctx.createDynamicsCompressor()
  mix.threshold.value = -13
  mix.knee.value = 10
  mix.ratio.value = 6
  mix.attack.value = .003
  mix.release.value = .16
  mix.connect(master)

  // One noise table, with independent read heads for stereo air and passing cars.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate)
  const samples = noise.getChannelData(0)
  const level = Math.sqrt(ctx.sampleRate / 48000)
  for (let i = 0; i < samples.length; i++) samples[i] = (2 * Math.random() - 1) * level
  function hiss(loop = true) {
    const src = ctx.createBufferSource()
    src.buffer = noise
    src.loop = loop
    if (loop) src.start(0, Math.random() * noise.duration)
    return src
  }
  const air = ctx.createChannelMerger(2)
  for (let i = 0; i < 2; i++) hiss().connect(air, 0, i)
  const mono = hiss()
  function band(source, hz, q, out = mix) {
    const volume = gain(out)
    const eq = filter(volume, 'bandpass', hz, q)
    source.connect(eq)
    return { hz: eq.frequency, volume: volume.gain }
  }

  const exhaust = gain(mix)
  const muffler = filter(exhaust, 'lowpass', 500, -2)
  const pressure = gain(muffler, 1)
  const tail = oscillator(pressure)
  const intake = gain(mix)
  const manifold = filter(intake, 'bandpass', 700, 1.2)
  const valves = oscillator(manifold)
  // Vary pressure between firings and let the crank wander a few cents at
  // steady RPM. Intake and exhaust must stay locked to the same crank.
  const roughness = gain(pressure.gain)
  mono.connect(filter(roughness, 'bandpass', 65, 1.4))
  const jitter = gain(tail.detune)
  jitter.connect(valves.detune)
  mono.connect(filter(jitter, 'lowpass', 32, -3))
  const breath = band(mono, 850, 1)
  const road = band(air, 190, .7)
  const wind = band(air, 650, .8)
  const scrub = band(air, 1400, 2)
  const squeal = band(mono, 950, 32)
  const panel = ctx.createStereoPanner()
  panel.connect(mix)
  const rattle = band(mono, 580, 6, panel)

  const passWave = firingWave(ctx, motors['Sora GT'].pulses)
  const voices = Array.from({ length: 3 }, () => {
    const pan = ctx.createStereoPanner()
    pan.connect(mix)
    const motor = gain(pan)
    const osc = oscillator(filter(motor, 'lowpass', 590, -3))
    osc.setPeriodicWave(passWave)
    return { pan: pan.pan, motor: motor.gain, pitch: osc.frequency, rush: band(hiss(), 900, 1, pan) }
  })

  let now, player, model, gear, throttle, nextHit, nextTouch, nextLift
  function smooth(param, value, lag = .035) {
    // Start at the correct pitch and load before fading in after a pause.
    if (!player) param.setValueAtTime(value, now)
    else param.setTargetAtTime(value, now, lag)
  }
  function passing(car, traffic) {
    const height = car.y || 0
    const distance2 = c => (c.x - car.x) ** 2 + (c.z - car.z) ** 2 + (height-(c.y||0)) ** 2
    // Keep a voice attached through the pass, even when proximity order flips.
    // A new car has to be appreciably closer to steal an occupied voice.
    const range = 42
    for (const v of voices) {
      v.distance = v.car && traffic.includes(v.car) ? distance2(v.car) : Infinity
      if (v.distance >= range ** 2) v.car = null
    }
    for (const c of traffic) {
      const d = distance2(c)
      if (d >= range ** 2 || voices.some(v => v.car === c)) continue
      let far = voices[0]
      for (const v of voices) if (v.distance > far.distance) far = v
      if (!far.car || d < .8 * far.distance) {
        far.car = c
        far.distance = d
      }
    }
    const cos = Math.cos(car.heading), sin = Math.sin(car.heading)
    for (const v of voices) {
      const c = v.car
      if (!c) {
        smooth(v.motor, 0)
        smooth(v.rush.volume, 0)
        continue
      }
      const d = Math.sqrt(1 + v.distance)
      const x = (c.x - car.x) / d, z = (c.z - car.z) / d
      const listener = car.vx * x + car.vz * z - (car.vy || 0) * (height-(c.y||0)) / d
      const source = c.vx * x + c.vz * z
      const doppler = (343 + listener) / (343 + source)
      const proximity = unit(1 - d / range) ** 2 / Math.sqrt(1 + v.distance / 64)
      const speed = unit(c.speed / 15), relative = unit(Math.hypot(car.vx - c.vx, car.vz - c.vz) / 45)
      smooth(v.pan, .93 * (cos * x + sin * z), .02)
      smooth(v.pitch, (c.model === 3 ? 6 + 10 * speed : 8 + 14 * speed) * doppler, .02)
      smooth(v.motor, (.015 + .055 * speed) * proximity)
      smooth(v.rush.hz, (490 + 390 * speed + 430 * relative) * doppler, .02)
      smooth(v.rush.volume, (.19 * speed + .35 * relative) * proximity, .02)
    }
  }

  // Short, enveloped one-shots: a falling body resonance or a band of noise.
  const shots = new Set()
  function strike(hz, volume, duration, q = 0, delay = 0) {
    const start = now + delay
    const env = gain(mix)
    env.gain.setValueAtTime(0, start)
    env.gain.linearRampToValueAtTime(volume, start + .004)
    env.gain.exponentialRampToValueAtTime(.00001, start + duration)
    const src = q ? hiss(false) : ctx.createOscillator()
    if (q) {
      src.connect(filter(env, 'bandpass', hz, q))
      src.start(start, Math.random() * (noise.duration - duration))
    } else {
      src.frequency.setValueAtTime(hz, start)
      src.frequency.exponentialRampToValueAtTime(hz * .38, start + duration * .6)
      src.connect(env)
      src.start(start)
    }
    shots.add(src)
    src.onended = () => {
      shots.delete(src)
      env.disconnect()
    }
    src.stop(start + duration)
  }

  function update(active, car, input = {}, impact = 0, traffic = [], dt = 0, landing = 0) {
    now = ctx.currentTime
    if (!active) {
      if (!player) return
      master.gain.cancelScheduledValues(now)
      smooth(master.gain, 0, .003)
      master.gain.setValueAtTime(0, now + .024)
      for (const src of shots) src.stop(now + .024)
      player = null
      return
    }
    if (ctx.state !== 'running') return
    const motor = motors[car.spec.name]
    const pedal = car.gear < 0 ? input.brake : input.gas
    const rollingBack = car.gear < 0 ? car.speed > .1 : car.speed < -.1
    const braking = rollingBack || (car.gear < 0 ? input.gas : input.brake)
    const load = braking || car.shiftTime ? 0 : pedal || 0
    if (model !== motor) {
      model = motor
      tail.setPeriodicWave(firingWave(ctx, motor.pulses))
      valves.setPeriodicWave(firingWave(ctx, motor.pulses, true))
    }
    if (player !== car) {
      gear = car.gear
      throttle = load
      nextHit = nextTouch = nextLift = 0
    }
    if (!player) {
      master.gain.cancelScheduledValues(now)
      master.gain.setTargetAtTime(.78, now, .025)
    }
    const speed = Math.hypot(car.vx, car.vz)
    const rev = unit(car.rpm / car.spec.redline)
    const rolling = car.grounded === false ? 0 : unit(speed / 32)
    const slip = car.slip * unit(rolling * 5)
    const { total: damage, front, rear, left, right } = car.damage
    const shifting = gear !== car.gear
    if (shifting) {
      strike(132, .09, .15)
      strike(car.gear > gear ? 620 : 380, .56, .12, 2, .027)
      gear = car.gear
    }
    if (throttle > .55 && !load && !shifting && !car.shiftTime && rev > .4 && now >= nextLift) {
      strike(1000 * motor.tone, .34 * rev, .6, 1)
      strike(245, 1.3 * rev, .22, 1.4, .08)
      if (rev > .67) strike(165, .9, .16, 1.2, .17)
      nextLift = now + .45
    }
    throttle += (load - throttle) * (1 - Math.exp(-dt * (load ? 14 : 28)))
    const overrun = rev * (1 - throttle)
    const flutter = Math.sin(now * 17) * Math.sin(now * 31)
    const cut = rev > .985 ? .8 + .2 * Math.sin(now * 54) : 1
    const power = cut * (1 - damage * .32 * (1 - flutter))
    smooth(tail.frequency, car.rpm / 120, .025)
    smooth(valves.frequency, car.rpm / 120, .025)
    smooth(roughness.gain, 3 + 2 * overrun + 4 * damage)
    smooth(jitter.gain, 380 + 430 * (1 - rev) + 450 * damage + 500 * front)
    smooth(muffler.frequency, motor.tone * (310 + rev * 750 + throttle * 1350 + 650 * rear))
    smooth(exhaust.gain, (.05 + rev * .023 + throttle * .052 + overrun * flutter * .014) * power, .02)
    smooth(manifold.frequency, motor.tone * (420 + 880 * rev))
    smooth(intake.gain, (.018 + throttle * .072 + rev * .022) * power, .02)
    smooth(breath.hz, motor.tone * (340 + 930 * rev))
    smooth(breath.volume, .04 + .14 * throttle + .1 * overrun)
    smooth(road.hz, 140 + speed * 2.8)
    smooth(road.volume, .36 * rolling)
    smooth(wind.hz, 390 + speed * 6)
    smooth(wind.volume, .29 * unit(speed / 75) ** 1.5, .13)
    smooth(scrub.volume, .28 * slip)
    smooth(squeal.hz, 830 + speed * 5 - 160 * slip + 65 * flutter)
    smooth(squeal.volume, 1.15 * slip ** 1.5)
    smooth(panel.pan, (right - left) * .8)
    smooth(rattle.volume, damage * (.1 + rolling) * (.42 + .38 * flutter))
    passing(car, traffic)
    player = car

    if (impact > 1.5 && now >= nextHit) {
      const force = Math.sqrt(unit(impact / 27))
      strike(115, .36 * force, .44)
      strike(380, 1.6 * force, .52, .8)
      strike(2100, .69 * force, .19, 1.4)
      if (impact > 8) strike(1350, .56 * force, .6, 4, .08)
      nextHit = now + .11
    }
    if (landing > 1 && now >= nextTouch) {
      const force = unit(landing / 9)
      strike(94, .29 * force, .43)
      strike(290, 1.24 * force, .38, 1)
      strike(145, .14 * force, .23, 0, .085)
      nextTouch = now + .18
    }
  }

  function resume() {
    if (ctx.state === 'suspended' || ctx.state === 'interrupted') return ctx.resume()
  }
  return { resume, update }
}
