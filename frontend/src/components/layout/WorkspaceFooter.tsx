interface WorkspaceFooterProps {
  blockNumber?: number;
}

export function WorkspaceFooter({ blockNumber }: WorkspaceFooterProps) {
  return (
    <footer className="page-footer">
      <span>
        nuoma. <span>Įrangos nuoma su užstatu</span>
      </span>
      <span>
        Ethereum ·{" "}
        {blockNumber !== undefined
          ? `Blokas #${blockNumber}`
          : "Vietinis tinklas"}
      </span>
    </footer>
  );
}
