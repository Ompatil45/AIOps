'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, AudioLines, Boxes, CarFront, ChartNoAxesCombined, ChevronRight, CircleCheck, Cpu, Gauge, Factory, GitMerge, Menu, Radio, Server, Terminal, Thermometer, ScanLine, Ruler, Volume2, X, Zap } from 'lucide-react'
import { queries, usePlantStream } from '@/hooks/use-plant'
import { Badge, Brand, ErrorState, Loading, ThemeToggle } from '@/components/ui/primitives'
import { clock, metricInfo } from '@/lib/format'
import { isDemo } from '@/lib/services'
import { previewMachineId } from '@/lib/project'

const sections = [['Approach', '#approach'], ['Objectives', '#objectives'], ['Applications', '#applications']]
const features = [
  { icon: Cpu, title: 'IoT-Based Monitoring', body: 'Track temperature, vibration, current, sound, pressure, clearance, and strain at the machine.' },
  { icon: ChartNoAxesCombined, title: 'AI-Powered Analysis', body: 'Surface unusual patterns and forecast failure risk with a rule-based engine ready for future models.' },
  { icon: GitMerge, title: 'Root Cause Analysis', body: 'Correlate changes in sensor signals with software and network events on one timeline.' },
  { icon: Activity, title: 'Unified Dashboard', body: 'Track plant health, investigate incidents, and turn findings into maintenance work orders.' },
]
const domains = [
  { icon: CarFront, title: 'Automobile', body: 'Monitor presses, welding stations, and assembly lines.' },
  { icon: Factory, title: 'Smart Factories', body: 'See equipment health and production events together.' },
  { icon: Boxes, title: 'Warehouses & Logistics', body: 'Follow conveyors and automated handling equipment.' },
  { icon: Zap, title: 'Power & Energy Plants', body: 'Watch critical electrical and rotating equipment.' },
  { icon: Server, title: 'Production Facilities', body: 'Connect machine telemetry with operational software.' },
]
const technology = ['IoT Sensors', 'STM32', 'Raspberry Pi', 'MQTT', 'Software Logs', 'AI/ML', 'Root Cause Analysis', 'Live Dashboard']
const metricIcons = { temperature_c: Thermometer, vibration_rms_mm_s: AudioLines, current_a: Zap, acoustic_db: Volume2, pressure_kpa: Gauge, proximity_mm: ScanLine, strain_ue: Ruler }

function Counter({ value, title }: { value: number; title: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [display, setDisplay] = useState(value)
  useEffect(() => {
    const target = ref.current
    if (!target || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let cancelled = false
    let stop: (() => void) | undefined
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      observer.disconnect()
      void import('framer-motion').then(({ animate }) => {
        if (cancelled) return
        const controls = animate(0, value, { duration: 0.7, onUpdate: (n) => setDisplay(Math.round(n)) })
        stop = () => controls.stop()
      }).catch(() => setDisplay(value))
    })
    observer.observe(target)
    return () => { cancelled = true; observer.disconnect(); stop?.() }
  }, [value])
  return <div ref={ref}><strong aria-hidden="true">{display}</strong><span><span className="sr-only">{value} </span>{title}</span></div>
}

function ProductPreview() {
  const connected = usePlantStream(isDemo)
  const machine = useQuery({ ...queries.machine(previewMachineId), enabled: isDemo })
  const logs = useQuery({ ...queries.logs, enabled: isDemo })
  const predictions = useQuery({ ...queries.predictions, enabled: isDemo })
  const alerts = useQuery({ ...queries.alerts, enabled: isDemo })
  const asset = machine.data
  const prediction = predictions.data?.find((item) => item.machine_id === asset?.id)
  const activeAlerts = alerts.data?.filter((item) => item.machine_id === asset?.id && item.status === 'open') ?? []
  const visibleLogs = (logs.data ?? []).filter((item) => item.machine_id === asset?.id).slice(0, 3)
  return <section className="product-preview" aria-label="Live product preview">
    <header className="preview-bar"><span className="window-dots"><i/><i/><i/></span><span>FACTORY MONITOR</span><Activity size={16}/></header>
    {!isDemo ? <div className="preview-body"><p>Sign in to view live plant telemetry.</p><Link href="/auth/login" className="button primary">Sign in <ArrowRight size={17}/></Link></div>
    : machine.isError && !asset ? <div className="preview-body"><ErrorState error={machine.error} retry={() => void machine.refetch()}/></div>
    : !asset ? <div className="preview-body"><Loading label="Loading factory preview" rows={5}/></div>
    : <div className="preview-body">
      <div className="preview-machine"><div><span>{asset.plant} <span className="preview-divider">/</span> {asset.line}</span><strong>{asset.name}</strong></div><Badge tone={connected ? 'ok' : 'warn'} dot>{connected ? 'Live' : 'Disconnected'}</Badge></div>
      <div className="preview-metrics">{Object.entries(metricIcons).map(([key, Icon]) => {
        const metric = key as keyof typeof metricIcons
        const info = metricInfo[metric]
        const reading = asset.last.metrics[metric]
        return <div key={metric}><span><Icon size={13}/> {metric === 'vibration_rms_mm_s' ? 'Vibration' : info.label}</span><strong>{reading === null ? '—' : reading.toFixed(info.digits)} <small>{info.unit}</small></strong></div>
      })}</div>
      <div className="preview-log"><div className="preview-log-title"><span><Terminal size={13}/> Event stream</span><span>Rule-based model</span></div>
        <ul>{visibleLogs.map((log) => <li key={log.id}><time>{clock(log.ts)}</time><b>{log.level}</b><span>{log.message}</span></li>)}</ul>
      </div>
      <div className="preview-health"><CircleCheck size={20}/><div><strong>Machine health <b>{asset.health.score}%</b></strong><span>{prediction?.remaining_hours ? 'Elevated failure risk in the next 7 days' : 'No failure predicted in next 7 days'}</span></div></div>
      <div className="preview-alert"><span className="status-dot"/>{activeAlerts.length} active {activeAlerts.length === 1 ? 'alert' : 'alerts'} <span>·</span> {isDemo ? 'Demo telemetry' : 'Plant telemetry'}</div>
    </div>}
  </section>
}

export function Landing() {
  const [menu, setMenu] = useState(false)
  return <>
    <header className="landing-nav"><div className="container nav-inner">
      <Brand/>
      <nav className={menu ? 'marketing-links open' : 'marketing-links'} id="landing-links" aria-label="Project navigation">{sections.map(([label, url]) => <a key={url} href={url} onClick={() => setMenu(false)}>{label}</a>)}</nav>
      <div className="nav-actions"><ThemeToggle/><a className="button subtle explore-nav" href="#approach">Explore Project</a><Link className="button primary nav-signin" href="/auth/login">Sign in <ArrowUpRight size={15}/></Link><button className="icon-button menu-trigger" type="button" aria-label={menu ? 'Close navigation' : 'Open navigation'} aria-controls="landing-links" aria-expanded={menu} onClick={() => setMenu(!menu)}>{menu ? <X size={20}/> : <Menu size={20}/>}</button></div>
    </div></header>
    <main id="main">
      <section className="hero">
        <div className="container hero-grid"><div className="hero-copy">
          <div className="hero-kicker"><Radio size={15}/> Smart manufacturing</div>
          <h1>The AI that unifies <em>smart factory</em> monitoring</h1>
          <p>See machine signals, software logs, and maintenance risks together. Detect anomalies early and trace them to the events that caused them.</p>
          <div className="hero-actions"><Link className="button primary large" href="/auth/login" prefetch>Open dashboard <ArrowRight size={19}/></Link><a className="button secondary large" href="#approach">Explore Project <ArrowDown size={17}/></a></div>
          <div className="hero-note"><span className="status-dot"/> {isDemo ? 'Live demo data · No hardware required' : 'Factory operations dashboard'}</div>
        </div><ProductPreview/></div>
      </section>
      <div className="technology" aria-label="Project technologies"><div className="technology-track">{[false, true].map((duplicate) => <ul key={String(duplicate)} aria-hidden={duplicate}>{technology.map((item) => <li key={item}><span/> {item}</li>)}</ul>)}</div></div>
      <section className="container marketing-section" id="approach"><div className="section-heading"><span>Our approach</span><h2>One view of the factory floor</h2><p>Follow a signal from the sensor to the maintenance decision.</p></div>
        <div className="feature-grid">{features.map(({ icon: Icon, title, body }, index) => <article className="feature-card" key={title}><div><span className="feature-icon"><Icon size={21}/></span><span className="feature-number">0{index + 1}</span></div><h3>{title}</h3><p>{body}</p></article>)}</div>
      </section>
      <section className="quote-band" id="objectives"><div className="container quote-grid">
        <div><span className="section-kicker">The Fragmented Monitoring Problem</span><blockquote>“When machines and software are monitored separately, it takes longer to find what went wrong.”</blockquote></div>
        <div className="stats"><Counter value={3} title="Data Sources Unified"/><Counter value={7} title="Core Objectives"/><Counter value={5} title="Application Domains"/></div>
      </div></section>
      <section className="container marketing-section" id="applications"><div className="section-heading"><span>Applications</span><h2>Built for industrial operations</h2></div><div className="application-grid">{domains.map(({ icon: Icon, title, body }) => <article key={title}><Icon size={22}/><h3>{title}</h3><p>{body}</p></article>)}</div></section>
      <section className="architecture"><div className="container marketing-section"><div className="section-heading"><span>System architecture</span><h2>Edge to cloud</h2><p>The demo simulator follows the same telemetry contract as the future hardware path.</p></div><div className="architecture-grid">
        <article><Cpu size={25}/><h3>Edge Layer</h3><p>STM32 devices sample temperature, vibration, current, acoustic, pressure, proximity, and strain channels.</p></article><ChevronRight className="architecture-arrow" aria-hidden="true"/><article><Radio size={25}/><h3>Gateway Layer</h3><p>A Raspberry Pi aggregates device readings and forwards messages over MQTT.</p></article><ChevronRight className="architecture-arrow" aria-hidden="true"/><article><Activity size={25}/><h3>Operations Platform</h3><p>Telemetry and application logs meet in the analytics pipeline and the live dashboard.</p></article>
      </div></div></section>
      <section className="container marketing-section final-cta"><div><h2>Explore a live factory demo</h2><p>Inspect machines, follow live events, and simulate a fault from the dashboard.</p></div><Link className="button primary large" href="/auth/login" prefetch>Sign in <ArrowRight size={19}/></Link></section>
    </main>
    <footer className="landing-footer"><div className="container"><Brand/><span>Final-year engineering project 2026–2027</span><a href="#main">Back to top ↑</a></div></footer>
  </>
}

