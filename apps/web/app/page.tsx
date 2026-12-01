import { Button } from "@repo/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@repo/ui/components/card";

const exams = ["RPSC Programmer", "RPSC ACP", "DoIT Informatics Assistant"];

export default function HomePage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="space-y-2">
        <p className="text-sm font-medium text-muted-foreground">Coming soon</p>
        <h1 className="text-4xl font-bold tracking-tight">RPSC Technical Exam Prep</h1>
        <p className="text-muted-foreground">
          Notes, mock tests and leaderboards for Rajasthan technical government exams.
        </p>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Exams</CardTitle>
          <CardDescription>More exams will be added over time.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5">
            {exams.map((exam) => (
              <li key={exam}>{exam}</li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div>
        <Button disabled>Get started</Button>
      </div>
    </main>
  );
}
