// While the compose form loads.
export default function Loading() {
  return (
    <div className="mx-auto max-w-[560px] space-y-4 rounded-2xl bg-[#F6F3EE] p-4" role="status" aria-label="Loading">
      <div className="sugar-skeleton mx-auto h-5 w-28 rounded-full" />
      <div className="sugar-skeleton h-12 rounded-xl" />
      <div className="sugar-skeleton h-28 rounded-xl" />
      <div className="sugar-skeleton aspect-[358/150] rounded-xl" />
      <div className="sugar-skeleton h-12 rounded-2xl" />
    </div>
  );
}
