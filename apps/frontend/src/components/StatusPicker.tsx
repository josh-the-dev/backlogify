import type { GameStatus } from "@backlogify/types";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { STATUS_DOT_CLASSES, STATUS_OPTIONS } from "@/constants/game-status";
import { cn } from "@/lib/utils";

interface StatusPickerProps {
	value: GameStatus;
	onChange: (status: GameStatus) => void;
	label: string;
	disabled?: boolean;
	className?: string;
}

/** The compact status menu on tiles and rows. */
export function StatusPicker({
	value,
	onChange,
	label,
	disabled,
	className,
}: StatusPickerProps) {
	return (
		<Select
			value={value}
			onValueChange={(status: string) => onChange(status as GameStatus)}
			disabled={disabled}
		>
			<SelectTrigger
				size="sm"
				aria-label={label}
				className={cn(
					"text-muted-foreground hover:text-foreground dark:hover:bg-accent/50 -ml-2 h-7 gap-1.5 border-0 bg-transparent px-2 text-xs shadow-none dark:bg-transparent",
					className,
				)}
			>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{STATUS_OPTIONS.map((option) => (
					<SelectItem key={option.value} value={option.value}>
						<span
							aria-hidden
							className={cn(
								"size-2 shrink-0 rounded-full",
								STATUS_DOT_CLASSES[option.value],
							)}
						/>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
