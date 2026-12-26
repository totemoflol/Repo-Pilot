/** Identifiers approved by the Open Source Initiative that RepoPilot knows by name. */
const OSI_APPROVED = new Set([
  "0BSD", "AFL-3.0", "AGPL-3.0", "Apache-2.0", "Artistic-2.0", "BlueOak-1.0.0", "BSD-2-Clause", "BSD-3-Clause", "BSD-3-Clause-Clear", "BSL-1.0",
  "CECILL-2.1", "ECL-2.0", "EPL-1.0", "EPL-2.0", "EUPL-1.1", "EUPL-1.2", "GPL-2.0", "GPL-3.0", "ISC", "LGPL-2.1", "LGPL-3.0", "LPPL-1.3c", "MIT",
  "MIT-0", "MPL-2.0", "MS-PL", "MS-RL", "MulanPSL-2.0", "NCSA", "OFL-1.1", "OSL-3.0", "PostgreSQL", "Python-2.0", "Unlicense", "UPL-1.0", "Zlib",
]);

/** "GPL-3.0-or-later" -> "GPL-3.0" */
export const baseId = (id: string) => id.replace(/(?:-only|-or-later|\+)$/, "");
export const isOsiApproved = (id: string) => OSI_APPROVED.has(baseId(id));

/** Order matters: more specific texts come before those they contain. */
const TEXTS: [id: string, pattern: RegExp][] = [
  ["Commons-Clause", /commons clause.{0,40}license condition/],
  ["BUSL-1.1", /business source license 1\.1/],
  ["SSPL-1.0", /server side public license/],
  ["Elastic-2.0", /elastic license 2\.0/],
  ["PolyForm", /polyform (?:noncommercial|small business|shield|strict|internal use|free trial|perimeter)/],
  ["CC-BY-NC", /attribution-noncommercial/],
  ["CC-BY-SA-4.0", /attribution-sharealike 4\.0 international/],
  ["CC-BY-4.0", /attribution 4\.0 international/],
  ["CC0-1.0", /cc0 1\.0 universal/],
  ["AGPL-3.0", /^.{0,200}gnu affero general public license\s+version 3/],
  ["LGPL-3.0", /^.{0,200}gnu lesser general public license\s+version 3/],
  ["LGPL-2.1", /^.{0,200}gnu lesser general public license\s+version 2\.1/],
  ["GPL-3.0", /^.{0,200}gnu general public license\s+version 3/],
  ["GPL-2.0", /^.{0,200}gnu general public license\s+version 2/],
  ["Apache-2.0", /apache license,? version 2\.0/],
  ["MPL-2.0", /mozilla public license,?(?: version)? 2\.0/],
  ["EPL-2.0", /eclipse public license - v 2\.0/],
  ["BSL-1.0", /boost software license - version 1\.0/],
  ["OFL-1.1", /sil open font license version 1\.1/],
  ["Unlicense", /this is free and unencumbered software released into the public domain/],
  ["BSD-3-Clause", /redistribution and use in source and binary forms.*neither the name/],
  ["BSD-2-Clause", /redistribution and use in source and binary forms/],
  ["Zlib", /this software is provided ['‘’]as-is['‘’], without any express or implied warranty.*altered source versions/],
  ["0BSD", /permission to use, copy, modify, and\/or distribute this software for any purpose with or without fee is hereby granted\. the software/],
  ["ISC", /permission to use, copy, modify,? and(?:\/or)? distribute this software for any purpose with or without fee is hereby granted, provided/],
  ["MIT", /permission is hereby granted, free of charge, to any person obtaining a copy.*subject to the following conditions/],
  ["MIT-0", /permission is hereby granted, free of charge, to any person obtaining a copy/],
];

/** Recognises a licence by phrases its text always has. Null = unknown, never a guess. */
export function identifyLicence(text: string): string | null {
  const flat = text.slice(0, 60_000).toLowerCase().replace(/[“”]/g, '"').replace(/^[\s>*#/-]+/gm, "").replace(/\s+/g, " ").trim();
  return TEXTS.find(([, pattern]) => pattern.test(flat))?.[0] ?? null;
}

/** Identifiers named in an SPDX expression such as "MIT OR Apache-2.0". */
export const idsInExpression = (expression: string) =>
  expression.split(/\s+(?:OR|AND|WITH)\s+|[()/]/i).map((part) => part.trim()).filter(Boolean);
