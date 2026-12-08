import monkey3d from '../assets/monkey-3d.png'
import banana3d from '../assets/banana-3d.png'

interface MonkeyLoaderProps {
  label?: string
  fullscreen?: boolean
  size?: 'sm' | 'lg'
}

export function MonkeyLoader({
  label = 'Carregando...',
  fullscreen = false,
  size = 'lg',
}: MonkeyLoaderProps) {
  return (
    <div
      className={`monkey-loader${fullscreen ? ' monkey-loader-fullscreen' : ''} monkey-loader-${size}`}
      role="status"
      aria-live="polite"
    >
      <div className="monkey-loader-scene">
        <div className="monkey-loader-shadow" />
        <div className="monkey-loader-ring" />

        <div className="monkey-loader-center">
          <img
            src={monkey3d}
            alt="Macaquinho 3D carregando"
            className="monkey-loader-monkey"
          />
        </div>

        <div className="monkey-loader-orbit-tilt">
          <div className="monkey-loader-orbit-arm">
            <div className="monkey-loader-banana-holder">
              <img
                src={banana3d}
                alt=""
                className="monkey-loader-banana"
              />
            </div>
          </div>
        </div>
      </div>

      {label && <p className="monkey-loader-label">{label}</p>}
    </div>
  )
}
