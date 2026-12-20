// Profiles laid out like production-car styling bucks rather than stretching one
// bumper to four lengths. X values are fractions of half-width; Y values on the
// lamp are below the hood edge. Light sources, lenses and fascias stay attached
// when the body is damaged.
export const noseProfiles = [
  { sweep: .22, chin: .046, recess: .048, deckDrop: .226, hip: .097,
    lamp: [[.43,.165],[.49,.112],[.69,.081],[.89,.075],[.87,.153],[.77,.192]],
    drl: [[.48,.155],[.57,.133],[.76,.101],[.87,.097]],
    projectors: [[.64,.147],[.76,.132]],
    topGrille: [[0,.33],[.34,.33],[.39,.43],[.33,.49],[0,.49]],
    lower: [[0,.194],[.45,.194],[.49,.27],[.39,.31],[0,.31]],
    brakeDuct: [[.52,.225],[.92,.241],[.87,.386],[.60,.376]],
    blade: .011 },
  { sweep: .14, chin: .085, recess: .028, deckDrop: .155, hip: .067,
    lamp: [[.44,.131],[.50,.084],[.75,.052],[.93,.094],[.9,.178],[.64,.172]],
    drl: [[.49,.124],[.64,.100],[.83,.083],[.89,.104]],
    projectors: [[.60,.135],[.74,.124],[.83,.130]],
    topGrille: [[0,.33],[.40,.33],[.47,.54],[.36,.67],[0,.675]],
    lower: [[0,.176],[.44,.176],[.50,.246],[.43,.298],[0,.298]],
    brakeDuct: [[.54,.229],[.91,.236],[.95,.389],[.59,.353]],
    blade: .008 },
  { sweep: .080, chin: .105, recess: .028, deckDrop: .087, hip: .055,
    lamp: [[.42,.116],[.84,.099],[.93,.126],[.92,.252],[.47,.249],[.40,.203]],
    drl: [[.46,.206],[.52,.227],[.82,.218],[.89,.189]],
    projectors: [[.55,.164],[.74,.153]],
    topGrille: [[0,.43],[.42,.437],[.50,.582],[.45,.705],[0,.705]],
    lower: [[0,.198],[.52,.198],[.58,.312],[.49,.389],[0,.389]],
    brakeDuct: [[.63,.233],[.93,.25],[.92,.335],[.65,.337]],
    blade: .007 },
  { sweep: .12, chin: .105, recess: .036, deckDrop: .122, hip: .030,
    lamp: [[.38,.144],[.54,.095],[.74,.067],[.92,.045],[.89,.199],[.71,.216],[.49,.202]],
    drl: [[.44,.155],[.57,.132],[.73,.106],[.88,.080]],
    projectors: [[.59,.174],[.76,.158]],
    topGrille: [[0,.439],[.37,.432],[.49,.584],[.40,.667],[0,.667]],
    lower: [[0,.176],[.52,.176],[.55,.291],[.46,.386],[0,.386]],
    brakeDuct: [[.62,.213],[.93,.227],[.92,.355],[.65,.371]],
    blade: .008 },
]

/** Ease the shaped fascias into the straight wheel-arch area. */
export function fasciaOffset(x, y, z, { length, width, axle, profile }) {
  const sign = Math.sign(z)
  const seam = axle + .415
  const t = Math.min(1, Math.max(0, (Math.abs(z) - seam) / (length - seam)))
  if (t === 0) return 0
  const ease = t * t * (3 - 2 * t)
  const corner = Math.min(1.24, Math.abs(x) / width)
  const bumper = Math.max(0, (.49 - y) / .34)
  const upper = Math.max(0, (y - .51) / .43)
  const sweep = sign < 0 ? profile.sweep : profile.sweep * .68
  const chin = sign < 0 ? profile.chin : profile.chin * .84
  return -sign * ease * (sweep * corner ** 2.65 + chin * bumper ** 1.35
    + profile.recess * upper * (1 - .40 * corner))
}
