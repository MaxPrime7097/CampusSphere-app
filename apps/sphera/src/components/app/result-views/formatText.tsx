import React from 'react'

export const formatText = (text: any) => {
  if (!text || typeof text !== 'string') return text;
  
  const formatLine = (line: string) => {
    return line.split(/(\*\*.*?\*\*)/g).map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j} className="font-bold text-white">{part.slice(2, -2)}</strong>;
      }
      return part.replace(/\*\*/g, '');
    });
  };

  const lines = text.split('\n');
  const result: React.ReactNode[] = [];
  let i = 0;
  
  while (i < lines.length) {
    if (lines[i].trim().startsWith('|') && lines[i].includes('|')) {
      const tableLines = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        tableLines.push(lines[i].trim());
        i++;
      }
      
      result.push(
        <div key={`table-${i}`} className="my-4 overflow-x-auto rounded-xl border border-sphera-border bg-sphera-surface">
          <table className="w-full text-sm text-left">
            <thead className="bg-sphera-surface-2 border-b border-sphera-border text-xs uppercase text-sphera-text-muted">
              <tr>
                {tableLines[0].split('|').filter((cell, idx, arr) => !(cell.trim() === '' && (idx === 0 || idx === arr.length - 1))).map((cell, idx) => (
                  <th key={idx} className="px-4 py-3 font-semibold text-white/90">{formatLine(cell.trim())}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tableLines.slice(1).map((row, rowIdx) => {
                if (row.replace(/[-|:\s]/g, '').length === 0) return null;
                return (
                  <tr key={rowIdx} className="border-b border-sphera-border/50 hover:bg-sphera-surface-2/50 transition-colors last:border-0">
                    {row.split('|').filter((cell, colIdx, arr) => !(cell.trim() === '' && (colIdx === 0 || colIdx === arr.length - 1))).map((cell, colIdx) => (
                      <td key={colIdx} className="px-4 py-3 text-white/80">{formatLine(cell.trim())}</td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      );
    } else {
      result.push(
        <React.Fragment key={`line-${i}`}>
          {formatLine(lines[i])}
          {i < lines.length - 1 && <br />}
        </React.Fragment>
      );
      i++;
    }
  }
  
  return result;
};
