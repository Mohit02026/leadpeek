import { Component, Suspense, lazy, type ReactNode } from 'react'
import { BESPOKE_TEMPLATES } from '../templates'

class TemplateErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { hasError: boolean }> {
  state = { hasError: false }
  static getDerivedStateFromError() {
    return { hasError: true }
  }
  componentDidCatch(error: unknown) {
    console.error('Bespoke template failed to render, falling back to default layout:', error)
  }
  render() {
    return this.state.hasError ? this.props.fallback : this.props.children
  }
}

export interface PageData {
  template_variant: 'A' | 'B' | 'C'
  template_id?: string
  business_name: string
  phone: string
  city: string
  state: string
  category: string
  tagline: string
  hero: { headline: string; subheadline: string; cta: string }
  services: string[]
  benefits: string[]
  process_steps: string[]
  testimonials: string[]
  faq: Array<{ q: string; a: string }>
  published: boolean
  // Lead facts (address, rating, review_count) shown only by HTML templates.
  extras?: Record<string, string>
}

const HtmlTemplate = lazy(() => import('../templates/HtmlTemplate'))

export default function LandingPage({ data }: { data: PageData }) {
  if (data.template_id?.startsWith('html-')) return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <HtmlTemplate data={data} />
    </Suspense>
  )
  if (data.template_id) {
    const Bespoke = BESPOKE_TEMPLATES[data.template_id]
    if (Bespoke) return (
      <TemplateErrorBoundary key={data.template_id} fallback={<VariantB data={data} />}>
        <Suspense fallback={<div className="min-h-screen bg-[#0a0f1a]" />}>
          <Bespoke data={data} />
        </Suspense>
      </TemplateErrorBoundary>
    )
  }
  if (data.template_variant === 'A') return <VariantA data={data} />
  if (data.template_variant === 'C') return <VariantC data={data} />
  return <VariantB data={data} />
}

// ─── Variant A — Dynamic / Gradient ──────────────────────────────────────────

function VariantA({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }} className="min-h-screen bg-[#0a0f1a] text-white">
      {/* Nav */}
      <nav className="sticky top-0 z-50 backdrop-blur-md bg-white/5 border-b border-white/10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="font-bold text-lg tracking-tight">{data.business_name}</span>
          <a href={`tel:${data.phone}`} className="bg-sky-500 hover:bg-sky-400 text-white font-semibold text-sm px-5 py-2 rounded-full transition-colors">{data.phone || 'Call Us'}</a>
        </div>
      </nav>

      {/* Hero */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-[#1e3a5f] via-[#0369a1] to-[#0ea5e9] opacity-90" />
        <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 20% 50%, rgba(56,189,248,0.15) 0%, transparent 50%), radial-gradient(circle at 80% 20%, rgba(14,165,233,0.2) 0%, transparent 40%)' }} />
        <div className="relative max-w-4xl mx-auto px-6 py-24 text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 rounded-full px-4 py-1.5 text-sm text-sky-200 mb-8">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            {data.tagline}
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-tight mb-6 text-white">{data.hero.headline}</h1>
          <p className="text-lg text-sky-100/80 max-w-2xl mx-auto mb-10 leading-relaxed">{data.hero.subheadline}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a href={`tel:${data.phone}`} className="bg-white text-[#0369a1] font-bold px-8 py-4 rounded-full text-base hover:bg-sky-50 transition-colors shadow-lg">{data.hero.cta}</a>
            <a href="#services" className="border border-white/30 text-white font-semibold px-8 py-4 rounded-full text-base hover:bg-white/10 transition-colors">Our Services</a>
          </div>
        </div>
      </div>

      {/* Services */}
      {data.services.length > 0 && (
        <section id="services" className="py-20 px-6">
          <div className="max-w-6xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-3 text-white">What We Do</h2>
            <p className="text-sky-300/70 text-center text-sm mb-12">Professional services tailored for {data.city}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.services.map((s, i) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-5 hover:bg-white/8 hover:border-sky-500/30 transition-all">
                  <div className="w-8 h-8 rounded-lg bg-sky-500/20 flex items-center justify-center mb-3">
                    <span className="text-sky-400 font-bold text-sm">{i + 1}</span>
                  </div>
                  <p className="text-sm text-slate-200 leading-relaxed">{s}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Benefits */}
      {data.benefits.length > 0 && (
        <section className="py-16 px-6 bg-gradient-to-r from-[#0369a1]/20 to-[#0ea5e9]/10 border-y border-white/5">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10 text-white">Why Choose Us</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {data.benefits.map((b, i) => (
                <div key={i} className="flex items-start gap-3">
                  <span className="text-sky-400 text-xl mt-0.5 flex-shrink-0">✓</span>
                  <p className="text-slate-300 text-sm leading-relaxed">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Process */}
      {data.process_steps.length > 0 && (
        <section className="py-20 px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-12 text-white">How It Works</h2>
            <div className="space-y-6">
              {data.process_steps.map((step, i) => (
                <div key={i} className="flex items-start gap-5">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">{i + 1}</div>
                  <div className="pt-2 text-slate-300 text-sm leading-relaxed">{step}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      {data.testimonials.length > 0 && (
        <section className="py-16 px-6 bg-white/3 border-y border-white/5">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10 text-white">What Clients Say</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {data.testimonials.map((t, i) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-2xl p-5">
                  <div className="flex gap-0.5 mb-3">{[...Array(5)].map((_, j) => <span key={j} className="text-sky-400 text-xs">★</span>)}</div>
                  <p className="text-slate-300 text-sm leading-relaxed italic">{t}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      {data.faq.length > 0 && (
        <section className="py-20 px-6">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10 text-white">Common Questions</h2>
            <div className="space-y-4">
              {data.faq.map((f, i) => (
                <div key={i} className="bg-white/5 border border-white/10 rounded-xl p-5">
                  <p className="font-semibold text-sm text-sky-200 mb-2">{f.q}</p>
                  <p className="text-slate-400 text-sm leading-relaxed">{f.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <section className="py-16 px-6 bg-gradient-to-r from-[#0369a1] to-[#0ea5e9]">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-4 text-white">Ready to Get Started?</h2>
          <p className="text-sky-100/80 mb-8 text-sm">Serving {data.city}, {data.state} — call us today</p>
          <a href={`tel:${data.phone}`} className="bg-white text-[#0369a1] font-bold px-10 py-4 rounded-full inline-block hover:bg-sky-50 transition-colors">{data.hero.cta}</a>
        </div>
      </section>

      <footer className="py-8 px-6 text-center text-slate-500 text-xs border-t border-white/5">
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}

// ─── Variant B — Professional ─────────────────────────────────────────────────

function VariantB({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif" }} className="min-h-screen bg-white text-[#0f172a]">
      {/* Nav */}
      <nav className="sticky top-0 z-50 bg-white border-b border-slate-200 shadow-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="font-bold text-lg text-[#0369a1]">{data.business_name}</span>
          <a href={`tel:${data.phone}`} className="bg-[#0369a1] hover:bg-[#0284c7] text-white font-semibold text-sm px-5 py-2 rounded-lg transition-colors">{data.phone || 'Call Us'}</a>
        </div>
      </nav>

      {/* Hero */}
      <div className="bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-4xl mx-auto px-6 py-20 text-center">
          <span className="inline-block bg-blue-50 text-[#0369a1] text-xs font-semibold px-4 py-1.5 rounded-full mb-6 border border-blue-100">{data.tagline}</span>
          <h1 className="text-4xl md:text-5xl font-extrabold leading-tight mb-6 text-[#0f172a]">{data.hero.headline}</h1>
          <p className="text-lg text-slate-500 max-w-2xl mx-auto mb-10 leading-relaxed">{data.hero.subheadline}</p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a href={`tel:${data.phone}`} className="bg-[#0369a1] hover:bg-[#0284c7] text-white font-bold px-8 py-4 rounded-lg text-base transition-colors shadow-md">{data.hero.cta}</a>
            <a href="#services" className="border-2 border-slate-300 text-slate-700 font-semibold px-8 py-4 rounded-lg text-base hover:border-[#0369a1] hover:text-[#0369a1] transition-colors">View Services</a>
          </div>
        </div>
      </div>

      {/* Services */}
      {data.services.length > 0 && (
        <section id="services" className="py-20 px-6 bg-white">
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-12">
              <h2 className="text-2xl font-bold mb-2">Our Services</h2>
              <p className="text-slate-500 text-sm">Trusted by {data.city} residents</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {data.services.map((s, i) => (
                <div key={i} className="p-5 border border-slate-200 rounded-xl hover:border-[#0369a1]/30 hover:shadow-md transition-all group">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center mb-3 group-hover:bg-[#0369a1] transition-colors">
                    <svg className="w-4 h-4 text-[#0369a1] group-hover:text-white transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium">{s}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Benefits */}
      {data.benefits.length > 0 && (
        <section className="py-16 px-6 bg-slate-50 border-y border-slate-200">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10">Why Clients Choose Us</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {data.benefits.map((b, i) => (
                <div key={i} className="flex items-start gap-3 bg-white p-4 rounded-xl border border-slate-200">
                  <span className="w-5 h-5 rounded-full bg-emerald-100 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="text-emerald-600 text-xs font-bold">✓</span>
                  </span>
                  <p className="text-slate-600 text-sm leading-relaxed">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Process */}
      {data.process_steps.length > 0 && (
        <section className="py-20 px-6">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-12">How It Works</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6">
              {data.process_steps.map((step, i) => (
                <div key={i} className="text-center">
                  <div className="w-12 h-12 rounded-full bg-[#0369a1] text-white font-bold text-lg flex items-center justify-center mx-auto mb-4">{i + 1}</div>
                  <p className="text-slate-600 text-sm leading-relaxed">{step}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Testimonials */}
      {data.testimonials.length > 0 && (
        <section className="py-16 px-6 bg-blue-50 border-y border-blue-100">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10">Client Reviews</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
              {data.testimonials.map((t, i) => (
                <div key={i} className="bg-white rounded-xl p-5 border border-blue-100 shadow-sm">
                  <div className="flex gap-0.5 mb-3">{[...Array(5)].map((_, j) => <span key={j} className="text-amber-400 text-sm">★</span>)}</div>
                  <p className="text-slate-600 text-sm leading-relaxed italic">{t}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ */}
      {data.faq.length > 0 && (
        <section className="py-20 px-6">
          <div className="max-w-3xl mx-auto">
            <h2 className="text-2xl font-bold text-center mb-10">Frequently Asked Questions</h2>
            <div className="space-y-3">
              {data.faq.map((f, i) => (
                <div key={i} className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="bg-slate-50 px-5 py-3.5 font-semibold text-sm text-[#0f172a]">{f.q}</div>
                  <div className="px-5 py-3.5 text-slate-500 text-sm leading-relaxed">{f.a}</div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* CTA Banner */}
      <section className="py-16 px-6 bg-[#0369a1]">
        <div className="max-w-2xl mx-auto text-center">
          <h2 className="text-2xl font-bold mb-4 text-white">Get in Touch Today</h2>
          <p className="text-blue-200 mb-8 text-sm">Proudly serving {data.city}, {data.state}</p>
          <a href={`tel:${data.phone}`} className="bg-white text-[#0369a1] font-bold px-10 py-4 rounded-lg inline-block hover:bg-blue-50 transition-colors">{data.hero.cta}</a>
        </div>
      </section>

      <footer className="py-8 px-6 text-center text-slate-400 text-xs border-t border-slate-200">
        © {data.business_name} · {data.city}, {data.state}
      </footer>
    </div>
  )
}

// ─── Variant C — Minimal ──────────────────────────────────────────────────────

function VariantC({ data }: { data: PageData }) {
  return (
    <div style={{ fontFamily: "Georgia, 'Times New Roman', serif" }} className="min-h-screen bg-[#fafafa] text-[#111827]">
      {/* Nav */}
      <nav className="border-b border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between">
          <span className="font-bold text-base">{data.business_name}</span>
          <a href={`tel:${data.phone}`} className="text-sm font-semibold text-gray-700 hover:text-black border border-gray-300 px-4 py-2 rounded transition-colors">{data.phone || 'Call Us'}</a>
        </div>
      </nav>

      {/* Hero */}
      <div className="max-w-3xl mx-auto px-6 py-20">
        <p className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-5">{data.tagline}</p>
        <h1 className="text-3xl md:text-4xl font-bold leading-snug mb-6 text-gray-900">{data.hero.headline}</h1>
        <p className="text-base text-gray-500 leading-relaxed mb-10 max-w-xl">{data.hero.subheadline}</p>
        <a href={`tel:${data.phone}`} className="bg-gray-900 text-white font-semibold px-8 py-3.5 inline-block text-sm hover:bg-gray-700 transition-colors">{data.hero.cta}</a>
      </div>

      <hr className="border-gray-200 max-w-4xl mx-auto" />

      {/* Services */}
      {data.services.length > 0 && (
        <section className="max-w-4xl mx-auto px-6 py-16">
          <h2 className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-8">Services</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {data.services.map((s, i) => (
              <div key={i} className="flex items-start gap-3 py-3 border-b border-gray-100">
                <span className="text-gray-300 text-sm mt-0.5">—</span>
                <p className="text-sm text-gray-700 leading-relaxed">{s}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      <hr className="border-gray-200 max-w-4xl mx-auto" />

      {/* Benefits */}
      {data.benefits.length > 0 && (
        <section className="max-w-4xl mx-auto px-6 py-16">
          <h2 className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-8">Why Choose Us</h2>
          <div className="space-y-3">
            {data.benefits.map((b, i) => (
              <p key={i} className="text-sm text-gray-600 leading-relaxed pl-4 border-l-2 border-gray-200">{b}</p>
            ))}
          </div>
        </section>
      )}

      {/* Testimonials */}
      {data.testimonials.length > 0 && (
        <>
          <hr className="border-gray-200 max-w-4xl mx-auto" />
          <section className="max-w-4xl mx-auto px-6 py-16">
            <h2 className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-8">Reviews</h2>
            <div className="space-y-6">
              {data.testimonials.map((t, i) => (
                <blockquote key={i} className="text-base italic text-gray-600 leading-relaxed border-l-2 border-gray-200 pl-5">{t}</blockquote>
              ))}
            </div>
          </section>
        </>
      )}

      {/* FAQ */}
      {data.faq.length > 0 && (
        <>
          <hr className="border-gray-200 max-w-4xl mx-auto" />
          <section className="max-w-4xl mx-auto px-6 py-16">
            <h2 className="text-xs font-medium text-gray-400 uppercase tracking-widest mb-8">FAQ</h2>
            <div className="space-y-6">
              {data.faq.map((f, i) => (
                <div key={i}>
                  <p className="font-semibold text-sm text-gray-900 mb-1.5">{f.q}</p>
                  <p className="text-sm text-gray-500 leading-relaxed">{f.a}</p>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {/* Footer CTA */}
      <div className="border-t border-gray-200 bg-white">
        <div className="max-w-4xl mx-auto px-6 py-12 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="font-bold text-sm">{data.business_name}</p>
            <p className="text-xs text-gray-400">{data.city}, {data.state}</p>
          </div>
          <a href={`tel:${data.phone}`} className="bg-gray-900 text-white font-semibold px-8 py-3 text-sm hover:bg-gray-700 transition-colors">{data.hero.cta}</a>
        </div>
      </div>
    </div>
  )
}
