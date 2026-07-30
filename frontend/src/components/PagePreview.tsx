import LandingPage, { PageData } from './LandingPage'

interface Props {
  data: PageData
}

export default function PagePreview({ data }: Props) {
  return (
    <div style={{ width: 390, transform: 'scale(0.72)', transformOrigin: 'top center', marginBottom: -330 }}>
      <LandingPage data={data} />
    </div>
  )
}
