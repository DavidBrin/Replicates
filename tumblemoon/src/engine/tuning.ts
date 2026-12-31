/**
 * Every number that decides how the game feels, in one place.
 * World units: 1 unit is 1 CSS pixel at zoom 1; 20 units are one metre. y grows downward.
 */
export const TUNING = {
  dt: 1 / 120,
  unitsPerMetre: 20,
  radius: 22,

  gravityFloat: 780,
  gravityCurl: 2900,
  gravityGround: 640,

  /** Quadratic drag, per unit of distance. */
  dragAir: 0.00009,
  dragRoll: 0.00013,
  /** Extra constant slowdown on the ground when uncurled: small feet scurrying. */
  scurry: 90,
  minSpeed: 170,
  minSpeedPull: 900,
  /** Curled on an uphill is the mistake the game teaches against: a crawl, but never a stop. */
  crawlSpeed: 45,
  maxSpeed: 1750,

  /** Landing: below `smoothAngle` on a downslope is smooth; above `thudAngle` is a thud. Radians. */
  smoothAngle: 0.42,
  thudAngle: 0.85,
  smoothSlope: 0.1,
  /** The least share of its speed a landing can keep: a thud costs, it never stops you dead. */
  thudKeeps: 0.5,
  gradedAirTime: 0.22,
  smoothBoost: 45,

  streakForMoonstruck: 3,
  moonstruckSeconds: 7,

  dewBoost: 230,
  fireflyReach: 46,

  water: {
    /** Forward speed off the ramp that still skips when it meets the water. Slower goes under, and the run ends. */
    skipSpeed: 430,
    /** The share of its speed a skip keeps, and the paddling pace it soon fades to. */
    keeps: 0.4,
    paddle: 140,
    drag: 1.7,
  },

  cloudLine: -470,

  /** The whole world quickens as a run goes on: the same hills and flights, played faster. */
  tempo: { steadySeconds: 8, perSecond: 0.007, most: 1.6 },


  dawn: {
    startLead: 2300,
    maxLead: 2600,
    baseSpeed: 410,
    /** Dawn gains this much speed every second and never levels off: no run outlasts it. */
    perSecond: 7,
    graceSeconds: 5,
    /**
     * Rising through the clouds knocks dawn back this far and takes seconds off the clock that speeds it up;
     * while the flight stays up there it creeps at this share of its pace.
     */
    cloudPush: 350,
    cloudSeconds: 1.5,
    aboveClouds: 0.3,
  },

  score: {
    perMetre: 1,
    firefly: 5,
    smooth: 10,
    cloud: 40,
    leap: 100,
    land: 50,
  },
} as const;
