import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DeadEnd } from "./DeadEnd";

interface Props {
	children: ReactNode;
}

interface State {
	error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
	state: State = { error: null };

	static getDerivedStateFromError(error: Error): State {
		return { error };
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error("Uncaught error:", error, info.componentStack);
	}

	render() {
		if (this.state.error) {
			return (
				<div role="alert">
					<DeadEnd
						title="That's on us"
						message="Your saved games are safe. Refresh to carry on."
					>
						<Button onClick={() => window.location.reload()}>
							Refresh page
						</Button>
					</DeadEnd>
				</div>
			);
		}

		return this.props.children;
	}
}
