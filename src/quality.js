// Picture quality levels. `ratio` caps the device pixel ratio, `shadow` is
// the sun's shadow map size (0 turns shadows off), `crowd` the number of
// pedestrians and `rain` the number of rain streaks. "high" and "mid" match
// the earlier desktop and phone settings.
export const QUALITY={
  high:{ratio:2,shadow:4096,crowd:96,rain:9000},
  mid:{ratio:1.65,shadow:2048,crowd:52,rain:5000},
  low:{ratio:1,shadow:0,crowd:24,rain:2200},
}

// Phones and tablets start one level down; `?quality=` overrides.
export function chooseQuality(asked,mobile){
  if(QUALITY[asked])return asked
  return mobile?'mid':'high'
}
