import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { EmptyState, Button } from '../components/ui'

export function NotFound() {
  return (
    <div className="page">
      <div className="card">
        <EmptyState
          icon={<Compass size={30} />}
          title="This page wandered off"
          description="The link may be old, or the server was removed. The hive is still right where you left it."
          actions={
            <>
              <Link to="/" className="btn btn-primary">Back to dashboard</Link>
              <Link to="/servers" className="btn">View servers</Link>
            </>
          }
        />
      </div>
    </div>
  )
}
