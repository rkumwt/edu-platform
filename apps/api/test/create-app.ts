import { type INestApplication, type Type } from "@nestjs/common";
import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { AppModule } from "../src/app.module.js";
import { configureApp } from "../src/app.setup.js";

/** Boots the real AppModule (plus optional test-only controllers / overrides). */
export async function createTestApp(
  extraControllers: Type[] = [],
  customize: (builder: TestingModuleBuilder) => TestingModuleBuilder = (b) => b,
): Promise<INestApplication> {
  const builder = Test.createTestingModule({ imports: [AppModule], controllers: extraControllers });
  const moduleRef = await customize(builder).compile();
  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  return app;
}
