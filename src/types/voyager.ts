/**
 * LinkedIn's Voyager API returns a "normalized graph": a flat `included`
 * array holding every entity referenced anywhere in the response (profile,
 * positions, education, skills, ...), each tagged with a `$type` and an
 * `entityUrn`. The top-level `data` object mostly holds summary/reference
 * fields that point back into `included` by urn.
 *
 * We deliberately type this loosely (Record<string, unknown> style) rather
 * than modeling every field: LinkedIn changes these shapes without notice,
 * and a normalizer that reads defensively degrades gracefully instead of
 * throwing when a field disappears or is renamed.
 */
export interface VoyagerEntity {
  $type?: string;
  entityUrn?: string;
  [key: string]: unknown;
}

export interface VoyagerGraphResponse {
  data?: Record<string, unknown>;
  included?: VoyagerEntity[];
}
