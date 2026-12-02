import { type Seeder } from "../seeder.js";
import { demoContentSeeder } from "./demo-content.seeder.js";
import { demoPlansSeeder } from "./demo-plans.seeder.js";
import { examsSeeder } from "./exams.seeder.js";
import { permissionsAndRolesSeeder } from "./permissions-and-roles.seeder.js";
import { reservedUsernamesSeeder } from "./reserved-usernames.seeder.js";

/** Seeders run in this order. */
export const SEEDERS: Seeder[] = [
  examsSeeder,
  reservedUsernamesSeeder,
  permissionsAndRolesSeeder,
  demoContentSeeder,
  demoPlansSeeder,
];
