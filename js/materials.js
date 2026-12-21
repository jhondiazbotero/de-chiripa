// Materiales de los dados: cómo reciben la luz. La textura de cada uno se pinta en dice-skin.js.

export const MATERIALS = {
  plastico: { name: 'Plástico', ambient: 0.5, diffuse: 0.56, gloss: 0.32, specPow: 80, spec: 0.28, alpha: 1, bevel: 0.045 },
  marmol: { name: 'Mármol', ambient: 0.52, diffuse: 0.54, gloss: 0.42, specPow: 90, spec: 0.35, alpha: 1, bevel: 0.04 },
  madera: { name: 'Madera', ambient: 0.52, diffuse: 0.56, gloss: 0.1, specPow: 24, spec: 0.04, alpha: 1, bevel: 0.05 },
  metal: { name: 'Metal', ambient: 0.3, diffuse: 0.5, gloss: 0.55, specPow: 26, spec: 0.5, sky: 0.28, alpha: 1, bevel: 0.035 },
  cristal: { name: 'Cristal', ambient: 0.7, diffuse: 0.3, gloss: 0.75, specPow: 60, spec: 0.6, alpha: 0.48, bevel: 0.035, glass: true },
};
