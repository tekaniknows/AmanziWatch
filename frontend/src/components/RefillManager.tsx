import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Droplets, History, X } from 'lucide-react'
import { recordRefill, getTankRefills } from '../services/api'
import type { Tank, RefillHistory } from '../types'

interface Props {
  tank: Tank
}

export default function RefillManager({ tank }: Props) {
  const [open, setOpen] = useState(false)
  const [previous, setPrevious] = useState('')
  const [next, setNext] = useState('')
  const [notes, setNotes] = useState('')
  const [history, setHistory] = useState<RefillHistory[]>([])
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [historyError, setHistoryError] = useState('')
  const [success, setSuccess] = useState('')
  const [refresh, setRefresh] = useState(0)

  const submitting = useRef(false)

  const previousValue = Number(previous)
  const nextValue = Number(next)

  const valid =
    previous.trim() !== '' &&
    next.trim() !== '' &&
    Number.isFinite(previousValue) &&
    Number.isFinite(nextValue) &&
    previousValue >= 0 &&
    previousValue <= 100 &&
    nextValue > previousValue &&
    nextValue <= 100

  const litres = valid
    ? tank.capacity_litres *
      (nextValue - previousValue) / 100
    : 0

  useEffect(() => {
    if (!open) return

    const controller = new AbortController()

    setLoading(true)
    setHistoryError('')

    getTankRefills(tank.id, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setHistory(data)
        }
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setHistoryError(
            err instanceof Error
              ? err.message
              : 'Unable to load refill history.',
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false)
        }
      })

    return () => controller.abort()
  }, [open, tank.id, refresh])

  function openManager() {
    setPrevious(
      tank.reading_is_fresh &&
      tank.water_level_percent !== null
        ? String(tank.water_level_percent)
        : '',
    )
    setNext('')
    setNotes('')
    setError('')
    setSuccess('')
    setHistory([])
    setOpen(true)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!valid || submitting.current) return

    submitting.current = true
    setSaving(true)
    setError('')
    setSuccess('')

    try {
      const result = await recordRefill(tank.id, {
        previous_level_percent: previousValue,
        new_level_percent: nextValue,
        notes: notes.trim() || undefined,
      })

      setSuccess(
        `Refill recorded: ${
          result.estimated_litres_added.toLocaleString()
        } litres.`,
      )

      setPrevious('')
      setNext('')
      setNotes('')
      setRefresh((value) => value + 1)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to record refill.',
      )
    } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  const inputClass =
    'mt-2 w-full rounded-xl border border-slate-200 ' +
    'bg-white px-4 py-3 text-sm text-slate-900 ' +
    'outline-none focus:border-teal-500'

  return (
    <>
      <button
        type="button"
        onClick={openManager}
        className="mt-3 flex w-full items-center
          justify-center gap-2 rounded-xl bg-teal-600
          px-4 py-3 text-sm font-semibold text-white
          hover:bg-teal-700"
      >
        <Droplets size={17} />
        Record Refill
      </button>

      {open && (
        <div className="fixed inset-0 z-[100] flex
          items-center justify-center bg-slate-950/60 p-4">

          <section
            role="dialog"
            aria-modal="true"
            aria-label={`Refill management for ${tank.name}`}
            className="max-h-[90vh] w-full max-w-2xl
              overflow-y-auto rounded-2xl bg-white
              p-5 shadow-2xl sm:p-7"
          >
            <div className="flex items-start
              justify-between gap-4">

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Water refill management
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  {tank.name} - {tank.community_name}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close refill management"
                disabled={saving}
                onClick={() => setOpen(false)}
                className="rounded-lg p-2 text-slate-500
                  hover:bg-slate-100 disabled:opacity-50"
              >
                <X size={22} />
              </button>
            </div>

            <form
              onSubmit={submit}
              className="mt-6 space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">

                <label className="text-sm font-medium text-slate-700">
                  Previous water level (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    disabled={saving}
                    value={previous}
                    onChange={(e) => setPrevious(e.target.value)}
                    className={inputClass}
                  />
                </label>

                <label className="text-sm font-medium text-slate-700">
                  New water level (%)
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    required
                    disabled={saving}
                    value={next}
                    onChange={(e) => setNext(e.target.value)}
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="rounded-xl border border-teal-100
                bg-teal-50 p-4">

                <p className="text-sm text-teal-700">
                  Estimated water added
                </p>

                <p className="mt-1 text-2xl font-bold text-teal-900">
                  {litres.toLocaleString(undefined, {
                    maximumFractionDigits: 2,
                  })} L
                </p>

                <p className="mt-1 text-xs text-teal-700">
                  Tank capacity: {tank.capacity_litres.toLocaleString()} L
                </p>
              </div>

              <label className="block text-sm font-medium text-slate-700">
                Delivery notes (optional)
                <textarea
                  rows={3}
                  maxLength={500}
                  disabled={saving}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery details..."
                  className={inputClass}
                />
              </label>

              <p className="text-xs text-slate-500">
                Manual refill records do not change live sensor readings.
              </p>

              {error && (
                <div role="alert"
                  className="rounded-xl bg-red-50 p-3
                    text-sm text-red-700">
                  {error}
                </div>
              )}

              {success && (
                <div role="status"
                  className="rounded-xl bg-emerald-50 p-3
                    text-sm text-emerald-700">
                  {success}
                </div>
              )}

              <button
                type="submit"
                disabled={!valid || saving}
                className="w-full rounded-xl bg-teal-600
                  px-4 py-3 text-sm font-semibold text-white
                  hover:bg-teal-700 disabled:cursor-not-allowed
                  disabled:opacity-50"
              >
                {saving ? 'Recording...' : 'Save refill'}
              </button>
            </form>

            <div className="mt-7 border-t border-slate-200 pt-5">
              <h3 className="flex items-center gap-2
                font-bold text-slate-900">
                <History size={19} />
                Refill history
              </h3>

              <p className="mt-1 text-xs text-slate-500">
                Latest 50 refill records
              </p>

              {loading ? (
                <p className="py-5 text-sm text-slate-500">
                  Loading history...
                </p>
              ) : historyError ? (
                <p role="alert"
                  className="py-5 text-sm text-red-700">
                  {historyError}
                </p>
              ) : history.length === 0 ? (
                <p className="py-5 text-sm text-slate-500">
                  No refills recorded.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {history.map((item) => (
                    <div key={item.id}
                      className="rounded-xl border
                        border-slate-200 p-4">

                      <div className="flex flex-wrap
                        items-center justify-between gap-2">

                        <p className="font-bold text-teal-700">
                          +{item.estimated_litres_added.toLocaleString()} L
                        </p>

                        <span className="rounded-full bg-slate-100
                          px-3 py-1 text-xs capitalize text-slate-600">
                          {item.detection_method}
                        </span>
                      </div>

                      <p className="mt-2 text-sm text-slate-700">
                        {item.previous_level_percent}% to
                        {' '}{item.new_level_percent}%
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        {new Date(item.refilled_at).toLocaleString()}
                      </p>

                      {item.notes && (
                        <p className="mt-2 break-words
                          text-sm text-slate-600">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  )
}
