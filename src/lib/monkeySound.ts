import monkeySoundUrl from '../assets/monkey-sound.mp3'
import type { ThrowEmoji } from './types'

/**
 * Toca o som de macaco ao jogar banana ou cocô.
 * Cria uma nova instância de Audio para permitir sobreposição em arremessos seguidos.
 */
export function playMonkeySound(_emoji: ThrowEmoji): void {
  if (typeof window === 'undefined') return
  const audio = new Audio(monkeySoundUrl)
  audio.volume = 0.75
  void audio.play().catch(() => {
    // Ignora bloqueio de autoplay caso o usuário ainda não tenha interagido na aba.
  })
}
