import { describe, expect, it } from "vitest";
import { frameFor } from "@/lib/pageFrame";

describe("the part of the screen a click replaces", () => {
  const frames = ["/", "/events/1"];
  it("keeps an event's header between its tabs", () => {
    expect(frameFor(frames, "/events/1", "/events/1/playbook")).toBe("/events/1");
    expect(frameFor(frames, "/events/1/playbook", "/events/1")).toBe("/events/1");
  });
  it("is the whole page for anything else, also another event with a similar address", () => {
    expect(frameFor(frames, "/events/1", "/calendar")).toBe("/");
    expect(frameFor(frames, "/events/1", "/events/12")).toBe("/");
  });
  it("is nothing for a link to the same page (a filter, a jump mark)", () => {
    expect(frameFor(frames, "/ideas", "/ideas")).toBeNull();
  });
});
