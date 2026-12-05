
import { useState } from 'react'

import {
  Globe,
  LayoutDashboard,
  History,
  Settings,
  Plus,
  ArrowUp,
  Sparkles,
  Bot,
  Clock,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  LoaderCircle,
  Trash2,
  MousePointerClick,
  BrainCircuit,
  ListChecks,
  Camera,
  Server,
  Save,
  Trash
} from 'lucide-react'

function App() {

  // ==========================================
  // APPLICATION NAVIGATION
  // ==========================================

  const [activePage, setActivePage] = useState('dashboard')

  // ==========================================
  // API SETTINGS
  // ==========================================

  const [apiUrl, setApiUrl] = useState(() => {
    return localStorage.getItem('webpilot_api_url') ||
      'http://127.0.0.1:8000'
  })

  const [settingsSaved, setSettingsSaved] = useState(false)

  // ==========================================
  // TASK HISTORY
  // ==========================================

  const [taskHistory, setTaskHistory] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('webpilot_history') || '[]'
      )
    } catch {
      return []
    }
  })

  // ==========================================
  // BROWSER CONTROLS
  // ==========================================

  const [url, setUrl] = useState('')
  const [action, setAction] = useState('extract')
  const [target, setTarget] = useState('')
  const [amount, setAmount] = useState(600)

  // ==========================================
  // AI AGENT
  // ==========================================

  const [instruction, setInstruction] = useState('')
  const [aiPlan, setAiPlan] = useState(null)
  const [isAgentResult, setIsAgentResult] = useState(false)

  // ==========================================
  // EXECUTION STATE
  // ==========================================

  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [logs, setLogs] = useState([])

  // ==========================================
  // COMMON HELPERS
  // ==========================================

  const actionLabel = value =>
    value?.replace(/_/g, ' ') || 'Unknown action'

  function saveHistory(entry) {

    setTaskHistory(previous => {

      const updated = [
        {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toLocaleString(),
          ...entry
        },
        ...previous
      ].slice(0, 50)

      localStorage.setItem(
        'webpilot_history',
        JSON.stringify(updated)
      )

      return updated
    })
  }

  function saveSettings() {

    const cleanedUrl = apiUrl.trim().replace(/\/+$/, '')

    try {

      const parsed = new URL(cleanedUrl)

      if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Invalid protocol')
      }

      if (!parsed.hostname) {
        throw new Error('Missing hostname')
      }

      setApiUrl(cleanedUrl)

      localStorage.setItem(
        'webpilot_api_url',
        cleanedUrl
      )

      setSettingsSaved(true)
      setError('')

    } catch {

      setSettingsSaved(false)
      setError('Enter a valid HTTP or HTTPS backend URL.')

    }
  }

  // ==========================================
  // MANUAL BROWSER TASK
  // ==========================================

  async function runTask() {

    if (!url.trim() || loading) return

    if (
      (action === 'click_link' || action === 'click_button') &&
      !target.trim()
    ) {
      setError('Enter the text of the link or button to click.')
      return
    }

    setLoading(true)
    setResult(null)
    setAiPlan(null)
    setIsAgentResult(false)
    setError('')

    setLogs([
      'Task received',
      'Connecting to WebPilot backend...',
      'Starting browser automation...',
      `Preparing ${actionLabel(action)} action...`
    ])

    try {

      const response = await fetch(`${apiUrl}/browser/action`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          url: url.trim(),
          action,
          target: target.trim() || null,
          amount: Number(amount)
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Browser automation failed')
      }

      setResult(data)

      saveHistory({
        type: 'Manual browser task',
        instruction: `${actionLabel(action)} - ${url.trim()}`,
        url: data.page?.url || url.trim(),
        status: data.status || 'success'
      })

      setLogs(previous => [
        ...previous,
        'Browser action executed',
        'Webpage content extracted',
        'Screenshot captured',
        'Automation completed successfully!'
      ])

    } catch (err) {

      setError(err.message)

      saveHistory({
        type: 'Manual browser task',
        instruction: `${actionLabel(action)} - ${url.trim()}`,
        url: url.trim(),
        status: 'failed',
        error: err.message
      })

      setLogs(previous => [
        ...previous,
        `Task failed: ${err.message}`
      ])

    } finally {

      setLoading(false)

    }
  }

  // ==========================================
  // AI AGENT TASK
  // ==========================================

  async function runAgent() {

    if (!instruction.trim() || loading) return

    setLoading(true)
    setResult(null)
    setAiPlan(null)
    setIsAgentResult(true)
    setError('')

    setLogs([
      'AI instruction received',
      'Connecting to WebPilot AI...',
      'Sending instruction to Qwen3 4B...',
      'Generating multi-step browser plan...'
    ])

    try {

      const response = await fetch(`${apiUrl}/agent/run`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          instruction: instruction.trim()
        })
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'AI agent execution failed')
      }

      setAiPlan(data.generated_plan)
      setResult(data.execution)

      const execution = data.execution

      saveHistory({
        type: 'AI browser task',
        instruction: instruction.trim(),
        url: execution.page?.url ||
          data.generated_plan?.url || '',
        status: execution.status || 'unknown',
        completedSteps: execution.completed_steps ?? 0,
        totalSteps: execution.total_steps ?? 0
      })

      setLogs(previous => [
        ...previous,
        'AI action plan generated',
        `Browser navigation completed: ${
          execution.navigation?.url ||
          data.generated_plan.url
        }`,
        ...(execution.action_results || []).map(
          item =>
            `Step ${item.step}: ${actionLabel(item.action)} - ${item.status}`
        ),
        `Execution finished: ${
          execution.completed_steps
        }/${execution.total_steps} steps completed`,
        'Final webpage content collected',
        'Screenshot captured',
        execution.status === 'success'
          ? 'AI agent completed successfully!'
          : 'AI agent completed with some failed steps.'
      ])

    } catch (err) {

      setError(err.message)

      saveHistory({
        type: 'AI browser task',
        instruction: instruction.trim(),
        url: '',
        status: 'failed',
        error: err.message
      })

      setLogs(previous => [
        ...previous,
        `Task failed: ${err.message}`
      ])

    } finally {

      setLoading(false)

    }
  }

  // ==========================================
  // CLEAR CURRENT TASK
  // ==========================================

  function clearTask() {

    if (loading) return

    setUrl('')
    setTarget('')
    setAction('extract')
    setAmount(600)
    setInstruction('')
    setAiPlan(null)
    setIsAgentResult(false)
    setResult(null)
    setError('')
    setLogs([])

    setActivePage('dashboard')
  }

  // ==========================================
  // CLEAR HISTORY
  // ==========================================

  function clearHistory() {

    if (window.confirm('Are you sure you want to clear all task history?')) {

      setTaskHistory([])

      localStorage.removeItem('webpilot_history')

    }
  }

  // ==========================================
  // RESULT DATA
  // ==========================================

  const page = result?.page
  const actionResults = result?.action_results || []

  const executionStatus = result?.status

  return (

    <div className="min-h-screen bg-[#09090f] text-white flex">

      {/* ======================================
          SIDEBAR
      ====================================== */}

      <aside className="w-64 border-r border-white/10 p-5 hidden md:flex flex-col shrink-0">

        {/* LOGO */}

        <div className="flex items-center gap-3 mb-12">

          <div className="bg-violet-600 p-2 rounded-xl">
            <Globe size={23} />
          </div>

          <span className="text-xl font-bold">
            WebPilot
          </span>

        </div>

        {/* NEW TASK */}

        <button
          onClick={clearTask}
          disabled={loading}
          className="flex items-center gap-3 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 p-3 rounded-xl transition"
        >
          <Plus size={19} />
          New task
        </button>

        {/* NAVIGATION */}

        <nav className="mt-8 space-y-3 text-gray-400">

          <button
            onClick={() => setActivePage('dashboard')}
            className={`w-full flex gap-3 items-center p-3 rounded-lg transition ${
              activePage === 'dashboard'
                ? 'bg-white/10 text-white'
                : 'hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutDashboard size={19} />
            Dashboard
          </button>

          <button
            onClick={() => setActivePage('history')}
            className={`w-full flex gap-3 items-center p-3 rounded-lg transition ${
              activePage === 'history'
                ? 'bg-white/10 text-white'
                : 'hover:bg-white/5 hover:text-white'
            }`}
          >
            <History size={19} />
            Task history

            {taskHistory.length > 0 && (
              <span className="ml-auto text-xs bg-violet-600 px-2 py-1 rounded-full">
                {taskHistory.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActivePage('settings')}
            className={`w-full flex gap-3 items-center p-3 rounded-lg transition ${
              activePage === 'settings'
                ? 'bg-white/10 text-white'
                : 'hover:bg-white/5 hover:text-white'
            }`}
          >
            <Settings size={19} />
            Settings
          </button>

        </nav>

        {/* LOCAL MODE */}

        <div className="mt-auto border border-white/10 rounded-xl p-4">

          <div className="flex gap-2 items-center text-sm">
            <ShieldCheck className="text-green-400" size={18} />
            Local browser mode
          </div>

          <p className="text-xs text-gray-500 mt-2">
            Automation runs on your machine.
          </p>

        </div>

      </aside>

      {/* ======================================
          MAIN CONTENT
      ====================================== */}

      <main className="flex-1 min-w-0 p-6 md:p-10">

        {/* HEADER */}

        <header className="flex justify-between items-center">

          <div>

            <p className="text-sm text-gray-500">
              WORKSPACE / {activePage.toUpperCase()}
            </p>

            <h1 className="text-2xl font-semibold mt-2">
              {activePage === 'dashboard'
                ? 'Dashboard'
                : activePage === 'history'
                ? 'Task History'
                : 'Settings'}
            </h1>

          </div>

          <div className="flex items-center gap-2 text-sm text-violet-300">
            <BrainCircuit size={19} />
            AI Powered
          </div>

        </header>

        {/* ======================================
            DASHBOARD
        ====================================== */}

        {activePage === 'dashboard' && (

          <section className="max-w-4xl mx-auto mt-12">

            {/* INTRO */}

            <div className="text-center mb-10">

              <div className="inline-flex p-4 rounded-2xl bg-violet-600/20 text-violet-400 mb-5">
                <Sparkles size={32} />
              </div>

              <h2 className="text-4xl font-bold">
                What should I explore?
              </h2>

              <p className="text-gray-400 mt-4">
                Give WebPilot a task. Let AI navigate the web for you.
              </p>

            </div>

            {/* AI AGENT PANEL */}

            <div className="border border-violet-500/30 bg-[#12121c] rounded-2xl p-6 mb-6">

              <div className="flex items-center gap-3 mb-5">

                <div className="bg-violet-600/20 p-3 rounded-xl text-violet-400">
                  <Bot size={24} />
                </div>

                <div>

                  <h3 className="font-semibold text-lg">
                    AI Agent
                  </h3>

                  <p className="text-xs text-gray-500">
                    Powered by local Qwen3 4B
                  </p>

                </div>

              </div>

              <label className="text-sm text-gray-400 block mb-3">
                Describe what you want WebPilot to do
              </label>

              <textarea
                value={instruction}
                onChange={e => setInstruction(e.target.value)}
                placeholder="Example: Open https://example.com, extract content, scroll down and extract again"
                rows={4}
                disabled={loading}
                className="w-full bg-black/30 border border-white/10 rounded-xl p-4 outline-none focus:border-violet-500 resize-y text-white placeholder-gray-600"
              />

              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4 mt-5">

                <span className="text-xs text-gray-500">
                  <Sparkles size={14} className="inline mr-2" />
                  AI plans and executes multiple actions
                </span>

                <button
                  onClick={runAgent}
                  disabled={!instruction.trim() || loading}
                  className="flex items-center justify-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 p-3 px-5 rounded-xl transition"
                >

                  {loading ? (
                    <>
                      <LoaderCircle size={19} className="animate-spin" />
                      Running AI
                    </>
                  ) : (
                    <>
                      Execute with AI
                      <ArrowUp size={19} />
                    </>
                  )}

                </button>

              </div>

            </div>

            {/* MANUAL BROWSER CONTROL */}

            <div className="border border-white/15 bg-[#12121c] rounded-2xl p-5">

              <h3 className="font-semibold mb-5">
                Manual Browser Controls
              </h3>

              <label className="text-sm text-gray-400 block mb-3">
                Website URL
              </label>

              <div className="flex items-center gap-3 bg-black/30 rounded-xl px-4 py-3 mb-5">

                <Globe size={18} className="text-violet-400 shrink-0" />

                <input
                  type="text"
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full bg-transparent outline-none text-white placeholder-gray-600"
                />

              </div>

              <label className="text-sm text-gray-400 block mb-3">
                Browser action
              </label>

              <select
                value={action}
                onChange={e => setAction(e.target.value)}
                className="w-full bg-[#1b1b29] border border-white/10 rounded-xl p-3 text-white outline-none mb-5"
              >

                <option value="extract">
                  Extract webpage content
                </option>

                <option value="click_link">
                  Click a link
                </option>

                <option value="click_button">
                  Click a button
                </option>

                <option value="scroll">
                  Scroll webpage
                </option>

              </select>

              {(action === 'click_link' || action === 'click_button') && (

                <>
                  <label className="text-sm text-gray-400 block mb-3">
                    {action === 'click_link' ? 'Link text' : 'Button text'}
                  </label>

                  <input
                    value={target}
                    onChange={e => setTarget(e.target.value)}
                    placeholder="Enter exact visible text"
                    className="w-full bg-black/30 border border-white/10 rounded-xl p-3 outline-none mb-5"
                  />

                </>

              )}

              {action === 'scroll' && (

                <>
                  <label className="text-sm text-gray-400 block mb-3">
                    Scroll amount (pixels)
                  </label>

                  <input
                    type="number"
                    min="-3000"
                    max="3000"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    className="w-full bg-black/30 border border-white/10 rounded-xl p-3 outline-none mb-5"
                  />

                </>

              )}

              <div className="flex justify-between items-center">

                <span className="text-xs text-gray-500">
                  <MousePointerClick size={15} className="inline mr-2" />
                  Direct browser control
                </span>

                <button
                  onClick={runTask}
                  disabled={!url.trim() || loading}
                  className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 p-3 px-5 rounded-xl transition"
                >
                  Run action
                  <ArrowUp size={19} />
                </button>

              </div>

            </div>

            {/* AI GENERATED PLAN */}

            {aiPlan && (

              <div className="mt-6 rounded-2xl border border-violet-500/30 bg-[#12121c] p-6">

                <h3 className="font-semibold text-violet-300 mb-5 flex items-center gap-2">
                  <BrainCircuit size={20} />
                  AI Generated Plan
                </h3>

                <div className="mb-5">

                  <p className="text-gray-500 text-sm mb-2">
                    Website
                  </p>

                  <p className="text-sm break-all">
                    {aiPlan.url}
                  </p>

                </div>

                <div className="flex items-center gap-2 mb-4">

                  <ListChecks size={19} className="text-violet-400" />

                  <p className="font-medium">
                    Planned actions ({aiPlan.actions?.length || 0})
                  </p>

                </div>

                <div className="space-y-3">

                  {aiPlan.actions?.map((item, index) => (

                    <div
                      key={index}
                      className="flex items-start gap-3 bg-black/30 rounded-xl p-4"
                    >

                      <div className="w-8 h-8 shrink-0 rounded-lg bg-violet-600/20 text-violet-300 flex items-center justify-center text-sm font-semibold">
                        {index + 1}
                      </div>

                      <div className="flex-1 min-w-0">

                        <p className="capitalize font-medium text-sm">
                          {actionLabel(item.action)}
                        </p>

                        {item.target && (
                          <p className="text-gray-400 text-xs mt-2">
                            Target: {item.target}
                          </p>
                        )}

                        {item.action === 'scroll' && (
                          <p className="text-gray-400 text-xs mt-2">
                            Scroll amount: {item.amount} pixels
                          </p>
                        )}

                      </div>

                    </div>

                  ))}

                </div>

              </div>

            )}

            {/* EXECUTION MONITOR */}

            {logs.length > 0 && (

              <div className="mt-6 rounded-2xl border border-white/10 bg-[#12121c] p-6">

                <div className="flex justify-between items-center mb-6">

                  <h3 className="font-semibold text-lg">
                    Execution Monitor
                  </h3>

                  <span className={`text-xs px-3 py-1 rounded-full ${
                    loading
                      ? 'bg-violet-500/20 text-violet-300'
                      : error || executionStatus === 'failed'
                      ? 'bg-red-500/20 text-red-300'
                      : executionStatus === 'partial'
                      ? 'bg-yellow-500/20 text-yellow-300'
                      : 'bg-green-500/20 text-green-300'
                  }`}>
                    {loading
                      ? 'Running'
                      : error || executionStatus === 'failed'
                      ? 'Failed'
                      : executionStatus === 'partial'
                      ? 'Partial'
                      : 'Completed'}
                  </span>

                </div>

                <div className="space-y-5">

                  {logs.map((log, index) => (

                    <div key={index} className="flex gap-3 items-start">

                      {index === logs.length - 1 && loading ? (

                        <LoaderCircle
                          size={17}
                          className="text-violet-400 animate-spin shrink-0"
                        />

                      ) : error && log.startsWith('Task failed') ? (

                        <AlertCircle
                          size={17}
                          className="text-red-400 shrink-0"
                        />

                      ) : (

                        <CheckCircle2
                          size={17}
                          className="text-green-400 shrink-0"
                        />

                      )}

                      <p className="text-sm text-gray-300">
                        {log}
                      </p>

                    </div>

                  ))}

                </div>

              </div>

            )}

            {/* MULTI-STEP EXECUTION SUMMARY */}

            {isAgentResult && result && (

              <div className="mt-6 rounded-2xl border border-violet-500/30 bg-[#12121c] p-6">

                <div className="flex items-center gap-3 mb-5">

                  <ListChecks size={22} className="text-violet-400" />

                  <h3 className="font-semibold text-lg">
                    Multi-Step Execution
                  </h3>

                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">

                  <div className="bg-black/30 rounded-xl p-4">

                    <p className="text-gray-500 text-sm">
                      Completed steps
                    </p>

                    <p className="text-3xl font-bold text-green-400 mt-2">
                      {result.completed_steps ?? 0}
                    </p>

                  </div>

                  <div className="bg-black/30 rounded-xl p-4">

                    <p className="text-gray-500 text-sm">
                      Total steps
                    </p>

                    <p className="text-3xl font-bold text-white mt-2">
                      {result.total_steps ?? 0}
                    </p>

                  </div>

                </div>

                <div className="w-full bg-white/10 h-2 rounded-full overflow-hidden mb-6">

                  <div
                    className="h-full bg-violet-500 rounded-full transition-all"
                    style={{
                      width: `${
                        result.total_steps
                          ? (result.completed_steps / result.total_steps) * 100
                          : 0
                      }%`
                    }}
                  />

                </div>

                <h4 className="text-sm text-gray-400 mb-4">
                  Individual action results
                </h4>

                <div className="space-y-3">

                  {actionResults.map(item => (

                    <div
                      key={item.step}
                      className="flex items-center justify-between gap-3 bg-black/30 rounded-xl p-4"
                    >

                      <div className="flex items-center gap-3 min-w-0">

                        {item.status === 'success' ? (

                          <CheckCircle2
                            size={20}
                            className="text-green-400 shrink-0"
                          />

                        ) : (

                          <AlertCircle
                            size={20}
                            className="text-red-400 shrink-0"
                          />

                        )}

                        <div className="min-w-0">

                          <p className="text-sm font-medium">
                            Step {item.step}: {actionLabel(item.action)}
                          </p>

                          {item.error && (
                            <p className="text-xs text-red-400 mt-2 break-words">
                              {item.error}
                            </p>
                          )}

                        </div>

                      </div>

                      <span className={`text-xs shrink-0 ${
                        item.status === 'success'
                          ? 'text-green-400'
                          : 'text-red-400'
                      }`}>
                        {item.status}
                      </span>

                    </div>

                  ))}

                </div>

                <div className="mt-6 border-t border-white/10 pt-5 flex justify-between items-center">

                  <span className="text-sm text-gray-400">
                    Overall execution status
                  </span>

                  <span className={`text-sm font-semibold capitalize ${
                    result.status === 'success'
                      ? 'text-green-400'
                      : result.status === 'partial'
                      ? 'text-yellow-400'
                      : 'text-red-400'
                  }`}>
                    {result.status}
                  </span>

                </div>

              </div>

            )}

            {/* ERROR PANEL */}

            {error && (

              <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-5">

                <div className="flex gap-2 items-center text-red-400 font-semibold">
                  <AlertCircle size={19} />
                  Automation failed
                </div>

                <p className="text-sm text-gray-300 mt-3">
                  {error}
                </p>

              </div>

            )}

            {/* RESULTS PANEL */}

            {result && page && (

              <div className="mt-6 rounded-2xl border border-green-500/30 bg-[#12121c] p-6">

                <div className="flex justify-between items-center gap-3">

                  <h3 className="text-green-400 font-semibold text-lg">
                    {isAgentResult
                      ? 'AI Browser Results'
                      : 'Browser action completed!'}
                  </h3>

                  <button
                    onClick={clearTask}
                    className="text-gray-500 hover:text-white"
                    title="Clear result"
                  >
                    <Trash2 size={18} />
                  </button>

                </div>

                <div className="mt-6 space-y-5">

                  {!isAgentResult && (

                    <div>

                      <p className="text-sm text-gray-500 mb-2">
                        Executed action
                      </p>

                      <p className="font-medium capitalize">
                        {actionLabel(result.action_result?.action)}
                      </p>

                    </div>

                  )}

                  <div>

                    <p className="text-sm text-gray-500 mb-2">
                      Website URL
                    </p>

                    <p className="text-sm break-all">
                      {page.url}
                    </p>

                  </div>

                  <div>

                    <p className="text-sm text-gray-500 mb-2">
                      Page title
                    </p>

                    <p className="font-medium">
                      {page.title}
                    </p>

                  </div>

                  <div>

                    <p className="text-sm text-gray-500 mb-2">
                      Main heading
                    </p>

                    <p>{page.heading}</p>

                  </div>

                  <div>

                    <p className="text-sm text-gray-500 mb-2">
                      Extracted content
                    </p>

                    <div className="bg-black/30 rounded-xl p-4 max-h-80 overflow-y-auto">

                      <p className="text-gray-300 whitespace-pre-wrap text-sm leading-7">
                        {page.page_content}
                      </p>

                    </div>

                  </div>

                  <div className="bg-black/30 rounded-xl p-4">

                    <div className="flex items-center gap-2 mb-2">

                      <Camera size={17} className="text-violet-400" />

                      <p className="text-sm text-gray-500">
                        Screenshot
                      </p>

                    </div>

                    <p className="text-sm text-violet-300">
                      {result.screenshot || 'Screenshot captured'}
                    </p>

                  </div>

                  <div className="text-xs text-green-400">
                    Status: {result.status}
                  </div>

                </div>

              </div>

            )}

            {/* FEATURE CARDS */}

            <div className="grid md:grid-cols-3 gap-4 mt-8">

              {[
                [
                  'Browser automation',
                  'Navigate and interact with websites.',
                  MousePointerClick
                ],
                [
                  'AI task planning',
                  'Understand instructions using local AI.',
                  BrainCircuit
                ],
                [
                  'Multi-step execution',
                  'Execute several browser actions in sequence.',
                  ListChecks
                ]
              ].map(([title, description, Icon]) => (

                <div
                  key={title}
                  className="bg-[#12121c] border border-white/10 rounded-xl p-5"
                >

                  <Icon className="text-violet-400 mb-4" size={21} />

                  <h3 className="font-medium">
                    {title}
                  </h3>

                  <p className="text-sm text-gray-500 mt-2">
                    {description}
                  </p>

                </div>

              ))}

            </div>

          </section>

        )}

        {/* ======================================
            TASK HISTORY PAGE
        ====================================== */}

        {activePage === 'history' && (

          <section className="max-w-4xl mx-auto mt-12">

            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4 mb-8">

              <div>

                <h2 className="text-3xl font-bold">
                  Task History
                </h2>

                <p className="text-gray-400 mt-2">
                  View your previous WebPilot automation tasks.
                </p>

              </div>

              {taskHistory.length > 0 && (

                <button
                  onClick={clearHistory}
                  className="flex items-center justify-center gap-2 bg-red-500/10 hover:bg-red-500/20 text-red-400 px-4 py-3 rounded-xl transition"
                >
                  <Trash size={17} />
                  Clear history
                </button>

              )}

            </div>

            {/* HISTORY EMPTY STATE */}

            {taskHistory.length === 0 ? (

              <div className="bg-[#12121c] border border-white/10 rounded-2xl p-12 text-center">

                <History
                  size={42}
                  className="mx-auto text-violet-400 mb-5"
                />

                <h3 className="text-xl font-semibold">
                  No tasks yet
                </h3>

                <p className="text-gray-500 mt-3">
                  Your previous automation tasks will appear here.
                </p>

                <button
                  onClick={() => setActivePage('dashboard')}
                  className="mt-6 bg-violet-600 hover:bg-violet-500 px-5 py-3 rounded-xl transition"
                >
                  Start a new task
                </button>

              </div>

            ) : (

              <div className="space-y-4">

                <p className="text-sm text-gray-500 mb-4">
                  {taskHistory.length} saved tasks
                </p>

                {taskHistory.map(item => (

                  <div
                    key={item.id}
                    className="bg-[#12121c] border border-white/10 rounded-xl p-5 hover:border-violet-500/30 transition"
                  >

                    <div className="flex justify-between items-start gap-4">

                      <div className="min-w-0">

                        <div className="flex items-center gap-2">

                          {item.type === 'AI browser task' ? (
                            <BrainCircuit
                              size={19}
                              className="text-violet-400 shrink-0"
                            />
                          ) : (
                            <Globe
                              size={19}
                              className="text-violet-400 shrink-0"
                            />
                          )}

                          <h3 className="font-semibold">
                            {item.type}
                          </h3>

                        </div>

                        <p className="text-sm text-gray-300 mt-3 break-words">
                          {item.instruction}
                        </p>

                        {item.url && (

                          <p className="text-xs text-violet-300 mt-3 break-all">
                            {item.url}
                          </p>

                        )}

                        <p className="text-xs text-gray-500 mt-3 flex items-center gap-2">
                          <Clock size={13} />
                          {item.timestamp}
                        </p>

                        {item.completedSteps !== undefined && (

                          <p className="text-xs text-gray-400 mt-3">
                            {item.completedSteps}/{item.totalSteps} steps completed
                          </p>

                        )}

                        {item.error && (

                          <p className="text-xs text-red-400 mt-3 break-words">
                            {item.error}
                          </p>

                        )}

                      </div>

                      <span className={`text-xs font-semibold capitalize px-3 py-1 rounded-full shrink-0 ${
                        item.status === 'success'
                          ? 'bg-green-500/10 text-green-400'
                          : item.status === 'partial'
                          ? 'bg-yellow-500/10 text-yellow-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}>
                        {item.status}
                      </span>

                    </div>

                  </div>

                ))}

              </div>

            )}

          </section>

        )}

        {/* ======================================
            SETTINGS PAGE
        ====================================== */}

        {activePage === 'settings' && (

          <section className="max-w-4xl mx-auto mt-12">

            <div className="mb-8">

              <h2 className="text-3xl font-bold">
                Settings
              </h2>

              <p className="text-gray-400 mt-2">
                Manage your WebPilot workspace configuration.
              </p>

            </div>

            <div className="space-y-5">

              {/* BACKEND CONFIGURATION */}

              <div className="bg-[#12121c] border border-white/10 rounded-2xl p-6">

                <h3 className="font-semibold text-lg flex items-center gap-3">

                  <Server
                    size={21}
                    className="text-violet-400"
                  />

                  Backend Configuration

                </h3>

                <label className="block text-sm text-gray-400 mt-6 mb-3">
                  Backend API URL
                </label>

                <input
                  value={apiUrl}
                  onChange={e => {
                    setApiUrl(e.target.value)
                    setSettingsSaved(false)
                  }}
                  placeholder="http://127.0.0.1:8000"
                  className="w-full bg-black/30 border border-white/10 rounded-xl p-4 outline-none focus:border-violet-500"
                />

                <p className="text-xs text-gray-500 mt-3">
                  Address of your WebPilot FastAPI backend.
                </p>

                <button
                  onClick={saveSettings}
                  className="mt-5 flex items-center gap-2 bg-violet-600 hover:bg-violet-500 px-5 py-3 rounded-xl transition"
                >
                  <Save size={17} />
                  Save settings
                </button>

                {settingsSaved && (

                  <p className="text-green-400 text-sm mt-4 flex items-center gap-2">
                    <CheckCircle2 size={16} />
                    Settings saved successfully!
                  </p>

                )}

              </div>

              {/* AI CONFIGURATION */}

              <div className="bg-[#12121c] border border-white/10 rounded-2xl p-6">

                <h3 className="font-semibold text-lg flex items-center gap-3">

                  <BrainCircuit
                    size={21}
                    className="text-violet-400"
                  />

                  AI Configuration

                </h3>

                <div className="mt-6 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    AI model
                  </span>

                  <span className="text-violet-300 text-sm font-medium">
                    Qwen3 4B
                  </span>

                </div>

                <div className="mt-5 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    AI provider
                  </span>

                  <span className="text-sm">
                    Local Ollama
                  </span>

                </div>

                <div className="mt-5 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    AI planning
                  </span>

                  <span className="text-green-400 text-sm">
                    Enabled
                  </span>

                </div>

              </div>

              {/* BROWSER SECURITY */}

              <div className="bg-[#12121c] border border-white/10 rounded-2xl p-6">

                <h3 className="font-semibold text-lg flex items-center gap-3">

                  <ShieldCheck
                    size={21}
                    className="text-green-400"
                  />

                  Browser Security
                </h3>

                <div className="mt-6 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    Execution mode
                  </span>

                  <span className="text-green-400 text-sm">
                    Local browser
                  </span>

                </div>

                <div className="mt-5 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    Downloads
                  </span>

                  <span className="text-green-400 text-sm">
                    Disabled
                  </span>

                </div>

                <div className="mt-5 flex justify-between items-center">

                  <span className="text-gray-400 text-sm">
                    Browser permissions
                  </span>

                  <span className="text-green-400 text-sm">
                    Restricted
                  </span>

                </div>

              </div>

              {/* APPLICATION INFORMATION */}

              <div className="bg-[#12121c] border border-white/10 rounded-2xl p-6">

                <h3 className="font-semibold text-lg flex items-center gap-3">

                  <Globe
                    size={21}
                    className="text-violet-400"
                  />

                  About WebPilot

                </h3>

                <div className="mt-5 flex justify-between">

                  <span className="text-gray-400 text-sm">
                    Application
                  </span>

                  <span className="text-sm">
                    WebPilot
                  </span>

                </div>

                <div className="mt-4 flex justify-between">

                  <span className="text-gray-400 text-sm">
                    AI model
                  </span>

                  <span className="text-sm">
                    Qwen3 4B
                  </span>

                </div>

                <div className="mt-4 flex justify-between">

                  <span className="text-gray-400 text-sm">
                    History limit
                  </span>

                  <span className="text-sm">
                    50 tasks
                  </span>

                </div>

              </div>

            </div>

          </section>

        )}

        {/* ======================================
            FOOTER
        ====================================== */}

        <footer className="mt-24 text-center text-xs text-gray-600">

          <Clock size={13} className="inline mr-2" />

          WebPilot · AI-powered browser automation

        </footer>

      </main>

    </div>

  )

}

export default App
