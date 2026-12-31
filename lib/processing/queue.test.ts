import { expect, it } from "vitest";
import { QueueFullError, TaskQueue } from "@/lib/processing/queue";

it("runs a limited number at once, in order, and refuses more than may wait", async () => {
  const queue = new TaskQueue(1, 1);
  const order: string[] = [];
  let finishFirst = () => {};
  const first = queue.run(async () => {
    await new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    order.push("first");
  });
  const second = queue.run(async () => order.push("second"));
  await expect(queue.run(async () => {})).rejects.toBeInstanceOf(QueueFullError);
  expect(order).toEqual([]);

  finishFirst();
  await Promise.all([first, second]);
  expect(order).toEqual(["first", "second"]);
});

it("frees its place after a failure", async () => {
  const queue = new TaskQueue(1, 0);
  await expect(queue.run(() => Promise.reject(new Error("failed")))).rejects.toThrow("failed");
  await expect(queue.run(async () => "ok")).resolves.toBe("ok");
});
