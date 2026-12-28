// Compatibility glyph registry for SchematicDrawing.tsx.
// Clean geometric glyphs; aliases preserve renderer keys.
import { CLEAN_GLYPHS, BookGlyph } from './cleanGlyphs';
import type { BookGlyphDef } from './cleanGlyphs';

export type { BookGlyphDef };
export { BookGlyph };

export const BOOK_GLYPHS: Record<string, BookGlyphDef> = CLEAN_GLYPHS;
