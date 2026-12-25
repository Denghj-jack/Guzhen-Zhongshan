// Picture quality levels. `ratio` caps the device pixel ratio, `shadow` is
// the sun's shadow map size (0 turns shadows off), `crowd` the number of
// pedestrians, `near` how many metres away the finer bodies are used and
// `rain` the number of rain streaks. "high" and "mid" match
// the earlier desktop and phone settings.
export const QUALITY={
  high:{ratio:2,shadow:4096,crowd:96,near:20,rain:9000},
  mid:{ratio:1.65,shadow:2048,crowd:52,near:12,rain:5000},
  low:{ratio:1,shadow:0,crowd:24,near:7,rain:2200},
}

// Phones and tablets start one level down; `?quality=` overrides.
export function chooseQuality(asked,mobile){
  if(QUALITY[asked])return asked
  return mobile?'mid':'high'
}
