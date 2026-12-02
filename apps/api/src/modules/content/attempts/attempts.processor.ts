import { Processor, WorkerHost } from "@nestjs/bullmq";
import { type Job } from "bullmq";
import { QUEUES } from "../../../redis/queue.module.js";
import { AttemptsService } from "./attempts.service.js";

/** Delayed job scheduled at start: finalises attempts nobody submitted. */
@Processor(QUEUES.ATTEMPTS)
export class AttemptsProcessor extends WorkerHost {
  constructor(private readonly attempts: AttemptsService) {
    super();
  }

  async process(job: Job<{ attemptId: string }>): Promise<void> {
    await this.attempts.finalize(job.data.attemptId, true);
  }
}
