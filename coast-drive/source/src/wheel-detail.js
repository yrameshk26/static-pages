import * as T from 'three'

// Local axle is +X. A single revolved tire replaces the overlapping cylinders
// and toruses, so its shoulders have continuous normals and an actual rim seat.
export function tireGeometry(radius, halfWidth, rimRadius, segments = 44) {
  const profile = [
    [rimRadius, -.83], [radius * .81, -.98], [radius * .91, -1],
    [radius * .965, -.86], [radius * .992, -.65], [radius, -.43],
    [radius, .43], [radius * .992, .65], [radius * .965, .86],
    [radius * .91, 1], [radius * .81, .98], [rimRadius, .83],
    [rimRadius, -.83],
  ].map(([r, x]) => new T.Vector2(r, x * halfWidth))
  return new T.LatheGeometry(profile, segments).rotateZ(-Math.PI / 2)
}

export function brakeRotorGeometry(radius, x) {
  // The centre hat sits farther out than the swept steel friction surface.
  const profile = [[0, -.013], [radius, -.013], [radius, .004],
    [radius * .49, .004], [radius * .49, .023], [0, .023]]
    .map(([r, a]) => new T.Vector2(r, a))
  return new T.LatheGeometry(profile, 32).rotateZ(-Math.PI / 2).translate(x, 0, 0)
}
