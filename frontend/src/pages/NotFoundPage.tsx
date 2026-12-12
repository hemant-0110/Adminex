import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { StatePanel } from "../components/ui/StatePanel";

export function NotFoundPage() {
  return (
    <Card>
      <StatePanel
        icon={Compass}
        title="Route Not Found"
        description="The requested workspace path does not exist in the current Adminex build."
        action={
          <Link to="/">
            <Button variant="primary" size="sm">
              Return to Overview
            </Button>
          </Link>
        }
      />
    </Card>
  );
}
