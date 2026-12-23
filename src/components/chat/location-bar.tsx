import { cn } from '@/lib/utils'

/** A place name under ink. `place` is null until its owner shows it. */
export function LocationBar({
  place,
  className,
}: {
  place: string | null
  className?: string
}) {
  return (
    <span
      className={cn('bar font-semibold', className)}
      data-lifted={place !== null}
    >
      {place === null ? (
        <>
          <span className="sr-only">location hidden</span>
          <span aria-hidden className="invisible">
            somewhere on Earth
          </span>
        </>
      ) : (
        <bdi className="block truncate bg-sun px-[0.35em]">{place}</bdi>
      )}
      <span aria-hidden className="bar-ink" />
    </span>
  )
}
