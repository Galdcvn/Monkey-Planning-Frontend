import { useMemo, useState } from 'react'
import type { Socket } from 'socket.io-client'
import type { ClickUpSprintTask } from '../lib/types'
import { MonkeyLoader } from './MonkeyLoader'

const BASE_URL = import.meta.env.VITE_API_URL ?? '/'

interface ImportSprintModalProps {
  roomId: string
  socket: Socket
  userId: string
  initialUrl?: string
  onClose: () => void
}

export function ImportSprintModal({
  roomId,
  socket,
  userId,
  initialUrl = '',
  onClose,
}: ImportSprintModalProps) {
  const [url, setUrl] = useState(initialUrl)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [tasks, setTasks] = useState<ClickUpSprintTask[] | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [hideEstimated, setHideEstimated] = useState(false)
  const [selectedStatuses, setSelectedStatuses] = useState<Set<string>>(
    new Set(),
  )

  const statusOptions = useMemo(() => {
    if (!tasks) return []
    const map = new Map<
      string,
      { label: string; color?: string; count: number }
    >()
    for (const t of tasks) {
      const key = (t.status ?? 'sem status').toLowerCase()
      const existing = map.get(key)
      if (existing) {
        existing.count += 1
      } else {
        map.set(key, {
          label: t.status ?? 'Sem status',
          color: t.statusColor,
          count: 1,
        })
      }
    }
    return [...map.entries()].map(([key, info]) => ({ key, ...info }))
  }, [tasks])

  const visibleTasks = useMemo(() => {
    if (!tasks) return []
    return tasks.filter((t) => {
      if (hideEstimated && t.points !== null && t.points !== undefined) {
        return false
      }
      if (selectedStatuses.size > 0) {
        const key = (t.status ?? 'sem status').toLowerCase()
        if (!selectedStatuses.has(key)) return false
      }
      return true
    })
  }, [tasks, hideEstimated, selectedStatuses])

  const selectedVisibleCount = useMemo(
    () => visibleTasks.filter((t) => selectedIds.has(t.id)).length,
    [visibleTasks, selectedIds],
  )

  function toggleStatus(key: string) {
    setSelectedStatuses((prev) => {
      const next = new Set(prev)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  async function handleFetch(e: React.FormEvent) {
    e.preventDefault()
    const trimmed = url.trim()
    if (!trimmed) {
      setError('Cole a URL da Sprint do ClickUp.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`${BASE_URL}/clickup/sprint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          message?: string
        }
        throw new Error(
          body.message || 'Não foi possível buscar as tarefas da Sprint.',
        )
      }
      const data = (await res.json()) as { tasks?: ClickUpSprintTask[] }
      const list = Array.isArray(data.tasks) ? data.tasks : []
      setTasks(list)
      setSelectedIds(new Set(list.map((t) => t.id)))
      setSelectedStatuses(new Set())
    } catch (err) {
      setTasks(null)
      setError(
        err instanceof Error
          ? err.message
          : 'Erro ao buscar tarefas da Sprint.',
      )
    } finally {
      setLoading(false)
    }
  }

  function toggleTask(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  function selectAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const t of visibleTasks) next.add(t.id)
      return next
    })
  }

  function clearAllVisible() {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      for (const t of visibleTasks) next.delete(t.id)
      return next
    })
  }

  function handleImport() {
    const toImport = visibleTasks.filter((t) => selectedIds.has(t.id))
    if (toImport.length === 0) return

    socket.emit('task:createBatch', {
      roomId,
      userId,
      tasks: toImport.map((t) => ({
        title: t.title,
        link: t.url,
      })),
    })
    onClose()
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal sprint-import-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="modal-close"
          onClick={onClose}
          aria-label="Fechar"
        >
          ✕
        </button>

        <h2 className="modal-title">Importar Sprint do ClickUp</h2>

        <form onSubmit={handleFetch} className="sprint-import-form">
          <label className="field">
            <span>URL da Sprint / Lista</span>
            <div className="sprint-import-input-row">
              <input
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setError('')
                }}
                placeholder="https://app.clickup.com/.../v/l/..."
                autoFocus
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={loading}
              >
                {loading ? 'Buscando...' : 'Buscar'}
              </button>
            </div>
          </label>
        </form>

        {error && <p className="field-error">{error}</p>}

        {loading && (
          <div className="clickup-loading">
            <MonkeyLoader
              size="sm"
              label="Buscando tarefas da Sprint no ClickUp..."
            />
          </div>
        )}

        {!loading && tasks !== null && (
          <div className="sprint-import-results">
            {tasks.length === 0 ? (
              <p className="clickup-empty">
                Nenhuma tarefa encontrada nessa Sprint.
              </p>
            ) : (
              <>
                {statusOptions.length > 1 && (
                  <div
                    className="sprint-import-statuses"
                    role="group"
                    aria-label="Filtrar por status"
                  >
                    <button
                      type="button"
                      className={`sprint-status-chip${selectedStatuses.size === 0 ? ' active' : ''}`}
                      onClick={() => setSelectedStatuses(new Set())}
                    >
                      Todos ({tasks.length})
                    </button>
                    {statusOptions.map((st) => {
                      const active = selectedStatuses.has(st.key)
                      return (
                        <button
                          key={st.key}
                          type="button"
                          className={`sprint-status-chip${active ? ' active' : ''}`}
                          onClick={() => toggleStatus(st.key)}
                        >
                          <span
                            className="sprint-status-dot"
                            style={
                              st.color
                                ? { backgroundColor: st.color }
                                : undefined
                            }
                          />
                          <span>
                            {st.label} ({st.count})
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )}

                <div className="sprint-import-toolbar">
                  <div className="sprint-import-toolbar-actions">
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={selectAllVisible}
                    >
                      Marcar todas
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost btn-small"
                      onClick={clearAllVisible}
                    >
                      Desmarcar
                    </button>
                  </div>
                  <label className="sprint-import-filter">
                    <input
                      type="checkbox"
                      checked={hideEstimated}
                      onChange={(e) => setHideEstimated(e.target.checked)}
                    />
                    <span>Ocultar já pontuadas</span>
                  </label>
                </div>

                {visibleTasks.length === 0 ? (
                  <p className="clickup-empty">
                    Nenhuma tarefa corresponde aos filtros selecionados.
                  </p>
                ) : (
                  <ul className="sprint-import-list">
                    {visibleTasks.map((task) => {
                      const checked = selectedIds.has(task.id)
                      return (
                        <li key={task.id} className="sprint-import-item">
                          <label className="sprint-import-item-label">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleTask(task.id)}
                            />
                            <span className="sprint-import-item-title">
                              {task.title}
                            </span>
                            <span className="sprint-import-item-meta">
                              {task.status && (
                                <span
                                  className="sprint-import-status"
                                  style={
                                    task.statusColor
                                      ? { backgroundColor: task.statusColor }
                                      : undefined
                                  }
                                >
                                  {task.status}
                                </span>
                              )}
                              {task.points !== null &&
                                task.points !== undefined && (
                                  <span className="sprint-import-points">
                                    {task.points} pts
                                  </span>
                                )}
                            </span>
                          </label>
                        </li>
                      )
                    })}
                  </ul>
                )}

                <button
                  type="button"
                  className="btn btn-primary btn-block"
                  disabled={selectedVisibleCount === 0}
                  onClick={handleImport}
                >
                  Importar {selectedVisibleCount}{' '}
                  {selectedVisibleCount === 1 ? 'tarefa' : 'tarefas'}
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
