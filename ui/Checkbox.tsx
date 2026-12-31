import type { ComponentProps, PointerEvent as ReactPointerEvent } from 'react'

function animateCheckboxPress(event: ReactPointerEvent<HTMLSpanElement>) {
  if (event.button !== 0 || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const bounds = event.currentTarget.getBoundingClientRect()
  const ripple = event.currentTarget.querySelector<HTMLElement>('.checkbox-ripple')
  if (!ripple) return
  ripple.getAnimations().forEach((animation) => animation.cancel())
  ripple.style.left = `${event.clientX - bounds.left}px`
  ripple.style.top = `${event.clientY - bounds.top}px`
  ripple.animate([
    { transform: 'translate(-50%, -50%) scale(0.2)', opacity: 0.2 },
    { transform: 'translate(-50%, -50%) scale(2.6)', opacity: 0 },
  ], { duration: 240, easing: 'ease-out' })
}

export function Checkbox(props: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <span className="checkbox-control" onPointerDown={animateCheckboxPress}>
      <input {...props} type="checkbox" />
      <span className="checkbox-ripple" aria-hidden="true" />
    </span>
  )
}
