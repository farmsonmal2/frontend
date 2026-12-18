import { useSearchParams } from 'react-router-dom'

export default function Tablet() {
  const [params] = useSearchParams()
  const counter = params.get('counter')

  return (
    <main>
      <h1>태블릿 화면</h1>
      <p>창구: {counter ?? '지정되지 않음'}</p>
    </main>
  )
}
