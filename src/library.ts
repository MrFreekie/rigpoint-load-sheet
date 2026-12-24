// The Spec library, bundled at build time so the app works offline.

import libraryJson from '../data/spec-library.json';
import { indexByName, SpecLibrarySchema } from './schema/spec-library';

// CI validates the file, so a failure here means a broken build, not bad user input.
export const library = SpecLibrarySchema.parse(libraryJson);
export const libraryByName = indexByName(library);
