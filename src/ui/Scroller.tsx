import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { ScrollToPlugin } from 'gsap/ScrollToPlugin'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { session } from '../core/session.ts'
import { get, set } from '../core/store.ts'
import { stopTour } from '../core/tour.ts'

gsap.registerPlugin(ScrollTrigger, ScrollToPlugin)
const end = () => document.documentElement.scrollHeight - window.innerHeight

/** Scrolls the page itself, so a wheel or a key can interrupt at any time. */
export function travelTo(progress: number) {
  stopTour()
  const to = progress * end()
  const distance = Math.abs(to - window.scrollY) / Math.max(1, end())
  gsap.to(window, {
    scrollTo: { y: to, autoKill: true },
    duration: session.calm ? 0 : 0.8 + distance * 7,
    ease: 'sine.inOut',
    overwrite: true,
  })
}

/**
 * The page is one tall, empty track. ScrollTrigger maps it to `progress` with
 * a little inertia, and progress is all the scene knows about scrolling.
 */
export function Scroller() {
  const track = useRef<HTMLDivElement>(null)
  useEffect(() => {
    session.travel = travelTo
    history.scrollRestoration = 'manual'
    let landed = 0
    const context = gsap.context(() => {
      gsap.fromTo(
        session,
        { progress: 0 },
        {
          progress: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: track.current,
            start: 'top top',
            end: 'bottom bottom',
            scrub: session.calm ? true : 1.1,
            onUpdate(self) {
              // Scrolling on is the most natural way to leave a planet (unless autopilot is running).
              if (!get().planet || get().tour) landed = self.progress
              else if (Math.abs(self.progress - landed) > 0.006) set({ planet: null })
            },
          },
        },
      )
    })
    return () => {
      session.travel = undefined
      gsap.killTweensOf(window)
      context.revert()
    }
  }, [])
  return <div ref={track} className="track" aria-hidden="true" />
}
