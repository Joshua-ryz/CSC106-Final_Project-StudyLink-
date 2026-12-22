/**
 * Shared College List — SINGLE SOURCE OF TRUTH
 *
 * Used by:
 * - CollegeSelector component (registration Step 3 + Edit Profile)
 * - Server seed script (server/seed_colleges.ts) to keep the `colleges`
 *   table in sync with the options shown in the UI
 *
 * The `display` value ("CODE - Full name") is what gets stored/sent to the
 * backend, which extracts the code via extractCollegeCode() and maps it to
 * colleges.college_id. Do not change the format without updating the backend.
 */

export interface College {
  code: string
  name: string
  display: string
}

export const colleges: College[] = [
  { code: 'CED', name: 'College of Education', display: 'CED - College of Education' },
  { code: 'CAA', name: 'College of Agriculture and Agri-Industries', display: 'CAA - College of Agriculture and Agri-Industries' },
  { code: 'CMNS', name: 'College of Mathematics and Natural Sciences', display: 'CMNS - College of Mathematics and Natural Sciences' },
  { code: 'CHASS', name: 'College of Humanities and Social Sciences', display: 'CHASS - College of Humanities and Social Sciences' },
  { code: 'CCIS', name: 'College of Computing and Information Sciences', display: 'CCIS - College of Computing and Information Sciences' },
  { code: 'CEGS', name: 'College of Engineering and Geosciences', display: 'CEGS - College of Engineering and Geosciences' },
  { code: 'COFES', name: 'College of Forestry and Environmental Sciences', display: 'COFES - College of Forestry and Environmental Sciences' },
]