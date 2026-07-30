import { useEffect, useRef, type MutableRefObject } from 'react'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { usePrefersReducedMotion } from './PerfShell'

gsap.registerPlugin(ScrollTrigger)

/**
 * Drives a scroll-scrubbed hero animation while PINNING the trigger element
 * in place for the scroll distance between start/end. Without `pin: true`,
 * `start: 'top top' / end: 'bottom top'` scrubs progress 0→1 over exactly the
 * element's own height of scroll — but the element is simultaneously
 * scrolling OUT of view during that same distance, so progress reaches 1 (the
 * "finished" payoff state) right as the hero is disappearing off the top of
 * the viewport. Pinning holds the hero fixed on screen for that scroll
 * distance instead, so the animation's payoff is actually visible when it
 * fires, then normal scrolling resumes once progress reaches 1.
 */
export function useScrollProgress(triggerSelector: string): MutableRefObject<number> {
  const progress = useRef(0)
  const reducedMotion = usePrefersReducedMotion()

  useEffect(() => {
    if (reducedMotion) return
    const el = document.querySelector<HTMLElement>(triggerSelector)
    if (!el) return
    const trigger = ScrollTrigger.create({
      trigger: el,
      start: 'top top',
      end: 'bottom top',
      scrub: 0.5,
      pin: true,
      pinSpacing: true,
      anticipatePin: 1,
      onUpdate: (self) => { progress.current = self.progress },
    })
    return () => trigger.kill()
  }, [triggerSelector, reducedMotion])

  return progress
}
