import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useId, type ReactNode } from "react";

/** A question, answered with the choices inside it. */
export function ChoiceGroup({
	label,
	children,
}: {
	label: string;
	children: ReactNode;
}) {
	const id = useId();
	return (
		<div role="group" aria-labelledby={id}>
			<p id={id} className="mb-2 text-sm font-medium">
				{label}
			</p>
			<div className="flex flex-wrap gap-2">{children}</div>
		</div>
	);
}

export function Choice({
	isActive,
	disabled,
	onClick,
	className,
	children,
}: {
	isActive: boolean;
	disabled?: boolean;
	onClick: () => void;
	className?: string;
	children: ReactNode;
}) {
	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			aria-pressed={isActive}
			disabled={disabled}
			onClick={onClick}
			className={cn(
				"rounded-full",
				className,
				isActive &&
					"border-primary dark:border-primary text-primary hover:text-primary",
			)}
		>
			{children}
		</Button>
	);
}
