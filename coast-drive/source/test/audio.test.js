import assert from 'node:assert/strict'
import test from 'node:test'
import { engine } from '../src/audio.js'
import { Car, specs } from '../src/physics.js'

// Record the graph and automation targets without requiring an audio device.
function audio(t) {
  const outputs = [], sources = [], waves = [], pans = []
  const set = function(value, time) {
    assert.ok(Number.isFinite(value) && Number.isFinite(time))
    this.value = value
  }
  const param = () => ({
    value: 0, setValueAtTime: set, setTargetAtTime: set, linearRampToValueAtTime: set,
    exponentialRampToValueAtTime: set, cancelScheduledValues() {},
  })
  const node = () => ({
    connect(out) { if (out === ctx.destination) outputs.push(this) },
    disconnect() {},
  })
  const source = () => {
    const src = {
      ...node(), frequency: param(), detune: param(),
      start() { sources.push(this) },
      stop(time) { this.end = time },
      setPeriodicWave(wave) { this.wave = wave },
    }
    return src
  }
  const ctx = {
    currentTime: 0, sampleRate: 48000, state: 'running', destination: {},
    resume() { this.state = 'running' },
    createGain: () => ({ ...node(), gain: param() }),
    createBiquadFilter: () => ({ ...node(), frequency: param(), Q: param() }),
    createDynamicsCompressor: () => ({
      ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(),
    }),
    createBuffer: (_, n, rate) => ({ duration: n / rate, getChannelData: () => new Float32Array(n) }),
    createOscillator: source, createBufferSource: source, createChannelMerger: node,
    createStereoPanner() {
      const pan = param()
      pans.push(pan)
      return { ...node(), pan }
    },
    createPeriodicWave(re, im) {
      const energy = re.reduce((sum, x, i) => sum + (x ** 2 + im[i] ** 2) / 2, 0)
      assert.ok(Math.abs(energy - 1) < 1e-5)
      waves.push(re)
      return re
    },
  }
  globalThis.AudioContext = function() { return ctx }
  t.after(() => { delete globalThis.AudioContext })
  return { ctx, outputs, sources, pans, waves, ...engine() }
}

test('mute gates the entire mix, stops pending hits and ignores new ones', t => {
  const { ctx, outputs, sources, update, resume } = audio(t)
  const car = new Car()
  const continuous = sources.length
  update(true, car, {}, 22, [], .016, 7)
  assert.equal(outputs.length, 1)
  assert.ok(outputs[0].gain.value > 0)
  const hits = sources.slice(continuous)
  assert.ok(hits.length > 1)
  ctx.currentTime = .01
  update(false)
  assert.equal(outputs[0].gain.value, 0)
  assert.ok(hits.every(src => src.end <= ctx.currentTime + .03))
  update(false, car, {}, 24, [], .016, 9)
  assert.equal(sources.length, continuous + hits.length)
  ctx.state = 'suspended'
  resume()
  assert.equal(ctx.state, 'running')
  assert.equal(outputs[0].gain.value, 0)
})

test('models have distinct firing patterns and reuse voices through a traffic pass', t => {
  const { ctx, sources, waves, pans, update } = audio(t)
  const patterns = new Set()
  const continuous = sources.length
  for (const index of specs.keys()) {
    const car = new Car(index)
    const other = { x: 4, z: -8, vx: 0, vz: 12, speed: 12, model: 0 }
    car.vz = -30
    ctx.currentTime++
    update(true, car, { gas: 1 }, 0, [other], .016)
    patterns.add(waves.at(-2).join())
    assert.ok(pans.some(p => p.value > 0))
    const approach = sources.map(s => s.frequency.value)
    other.z = 8
    ctx.currentTime += .4
    update(true, car, { gas: 1 }, 0, [other], .016)
    assert.ok(sources.some((s, i) => s.frequency.value < approach[i]))
    car.heading = Math.PI
    update(true, car, { gas: 1 }, 0, [other], .016)
    assert.ok(pans.some(p => p.value < 0))
    update(false)
  }
  assert.equal(patterns.size, specs.length)
  assert.equal(sources.length, continuous)
})
