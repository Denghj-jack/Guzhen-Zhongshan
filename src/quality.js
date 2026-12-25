// Picture quality levels. `ratio` caps the device pixel ratio and `pixels`
// how many pixels are drawn at street level. `shadow` is the sun's shadow map
// size (0 turns shadows off), `crowd` the number of pedestrians, `near` how
// many metres away the finer bodies are used and `rain` the number of rain
// streaks. Modelled trees stand within `trees` and modelled cars within `cars`
// metres; `fronts` and `ground` are how far building fronts (facade.js) and
// paving (pavement.js) are worked out in detail. Desktops start on "high",
// phones on "mid".
export const QUALITY={
  high:{ratio:2,pixels:3.8e6,shadow:4096,crowd:96,near:20,trees:165,cars:240,fronts:150,ground:180,rain:9000},
  mid:{ratio:1.65,pixels:2.1e6,shadow:2048,crowd:52,near:12,trees:95,cars:150,fronts:100,ground:120,rain:5000},
  low:{ratio:1,pixels:1.1e6,shadow:0,crowd:24,near:7,trees:45,cars:80,fronts:0,ground:45,rain:2200},
}

// Phones and tablets start one level down; `?quality=` overrides.
export function chooseQuality(asked,mobile){
  if(QUALITY[asked])return asked
  return mobile?'mid':'high'
}
