// Картинка-заглушка, когда у заведения нет фото: предмет ниши на тоне палитры (objects.js).
import { objectScene } from './objects.js';

export function art(kind, c, variant = 0) {
  return objectScene(kind, c, variant);
}
