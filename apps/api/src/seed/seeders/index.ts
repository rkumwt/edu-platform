import { type Seeder } from "../seeder.js";
import { examsSeeder } from "./exams.seeder.js";
import { reservedUsernamesSeeder } from "./reserved-usernames.seeder.js";

/** Seeders run in this order. Phase 4 adds permissions and system roles. */
export const SEEDERS: Seeder[] = [examsSeeder, reservedUsernamesSeeder];
