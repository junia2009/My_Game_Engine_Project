/// <reference types="vite/client" />
interface InstallEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function installPanel(parent: HTMLElement) {
  const panel = document.createElement('details')
  panel.id = 'appInstall'
  panel.innerHTML = `<summary>ホーム画面に追加・オフライン利用</summary>
    <p role="status" id="appStatus"></p>
    <button hidden type="button">アプリをインストール</button>
    <p id="appHow">iPhoneではSafariの共有メニューから「ホーム画面に追加」を選びます。ほかの端末ではブラウザのインストールメニューも使えます。</p>
    <p>追加後は通信できる場所で一度アプリを起動し、準備完了を確認してください。作品は手動保存です。端末のデータを消す前に「書出」で控えを残してください。</p>`
  parent.append(panel)
  const status = panel.querySelector<HTMLElement>('#appStatus')!
  const how = panel.querySelector<HTMLElement>('#appHow')!
  const button = panel.querySelector('button')!
  const installed = () => {
    button.hidden = true
    how.textContent = 'ホーム画面やアプリ一覧から起動できます。'
  }
  if (matchMedia('(display-mode: standalone)').matches) installed()
  window.addEventListener('appinstalled', installed)
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    const offer = event as InstallEvent
    button.hidden = false
    button.onclick = async () => {
      button.hidden = true
      try {
        await offer.prompt()
        if ((await offer.userChoice).outcome === 'accepted') installed()
      } catch {
        how.textContent = 'ブラウザのメニューから追加してください。'
      }
    }
  })
  if (
    !import.meta.env.PROD ||
    !('serviceWorker' in navigator) ||
    !isSecureContext
  ) {
    status.textContent = 'この環境ではオフライン利用を準備できません。'
    return
  }
  status.textContent = 'スタジオと作例を保存しています…'
  const fail = () => {
    status.textContent =
      '準備できませんでした。通信環境と空き容量を確認してから再度開いてください。'
  }
  navigator.serviceWorker
    .register('./sw.js', { scope: './', updateViaCache: 'none' })
    .then((reg) => {
      const refresh = () => {
        if (reg.waiting && reg.active) {
          status.textContent =
            '更新があります。作品を保存し、スタジオと作例のタブをすべて閉じて開き直してください。'
        } else if (reg.active?.state === 'activated') {
          status.textContent =
            'オフライン準備完了。スタジオと作例3本を利用できます。'
        } else if (!reg.installing && !reg.waiting && !reg.active) fail()
      }
      const watch = () =>
        reg.installing?.addEventListener('statechange', refresh)
      reg.addEventListener('updatefound', watch)
      watch()
      refresh()
      navigator.serviceWorker.ready.then(refresh)
    })
    .catch(fail)
}
