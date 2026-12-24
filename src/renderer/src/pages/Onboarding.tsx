import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, ChevronLeft, Gamepad2, Gift, Lock, Play, Server, ShieldCheck, Zap } from 'lucide-react'
import { useAppStore } from '../store/useAppStore'
import { LogoMark, Wordmark } from '../components/Logo'
import { CreateServerFlow } from '../components/CreateServerFlow'
import { Button } from '../components/ui'

export function Onboarding() {
  const [wizard, setWizard] = useState(false)
  const saveSettings = useAppStore((state) => state.saveSettings)
  const servers = useAppStore((state) => state.servers)
  const navigate = useNavigate()

  const skip = async (): Promise<void> => {
    await saveSettings({ onboardingComplete: true })
    navigate(servers.length ? '/' : '/library')
  }

  const finish = async (serverId: string): Promise<void> => {
    await saveSettings({ onboardingComplete: true })
    navigate(`/servers/${serverId}`)
  }

  return (
    <div className="onboarding">
      <div className="hive-bg" />
      <div className="onboarding-top">
        <div className="brand">
          <LogoMark size={28} className="brand-mark" />
          <Wordmark />
        </div>
        <div className="row" style={{ gap: 10 }}>
          {wizard && (
            <Button variant="ghost" size="sm" onClick={() => setWizard(false)}>
              <ChevronLeft /> Back
            </Button>
          )}
          <Button variant="ghost" size="sm" onClick={() => void skip()}>
            Skip setup
          </Button>
        </div>
      </div>

      {!wizard ? (
        <div className="onboarding-welcome">
          <LogoMark size={108} className="onboarding-logo" glow />
          <span className="eyebrow">
            <Zap size={10} /> Free forever · no account
          </span>
          <h1>
            Your hive. Your games.
            <br />
            <em>Your rules.</em>
          </h1>
          <p className="lede">
            Host Minecraft, Valheim, CS2, Palworld and more on your own machine. One click to install, one address to
            share, zero subscriptions.
          </p>
          <div className="tagline">Host · Play · Scale</div>

          <div className="onboarding-ctas">
            <Button variant="primary" size="lg" onClick={() => setWizard(true)}>
              <Play /> Set up my first server
            </Button>
            <Button size="lg" onClick={() => void skip()}>
              Explore the app <ArrowRight />
            </Button>
          </div>

          <div className="onboarding-features">
            <div className="feature-tile">
              <div className="icon"><Gift /></div>
              <h4>Genuinely free</h4>
              <p>MIT licensed, no tiers, no player limits, no “pro” button hiding the good stuff.</p>
            </div>
            <div className="feature-tile">
              <div className="icon"><Lock /></div>
              <h4>Private by default</h4>
              <p>Worlds and configs never leave your computer. LAN discovery uses a tiny broadcast.</p>
            </div>
            <div className="feature-tile">
              <div className="icon"><Gamepad2 /></div>
              <h4>Any game, one app</h4>
              <p>Drop-in modules cover the big titles. Add your own with a single JSON manifest.</p>
            </div>
          </div>

          <div className="row" style={{ marginTop: 34, gap: 12 }}>
            <span className="badge"><ShieldCheck size={11} /> No telemetry</span>
            <span className="badge"><Server size={11} /> Windows · macOS · Linux</span>
            <span className="badge"><Zap size={11} /> Under 2 minutes</span>
          </div>
        </div>
      ) : (
        <CreateServerFlow embedded onFinish={(id) => void finish(id)} />
      )}
    </div>
  )
}
