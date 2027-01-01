import mark from "../../brand/mark.svg?inline";

/** The pile and the name. Put it in a link home. */
export function Logo() {
	return (
		<span className="font-display flex items-center gap-2.5 text-lg font-bold tracking-tight">
			<img src={mark} alt="" width={22} height={22} />
			Backlogify
		</span>
	);
}
