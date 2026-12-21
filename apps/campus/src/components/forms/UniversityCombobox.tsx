import { Combobox } from "@/components/ui/combobox";
import { CAMEROON_PRIVATE_UNIVERSITIES, type UniversityItem } from "@/components/forms/universities";

export type { UniversityItem } from "@/components/forms/universities";

interface UniversityComboboxProps {
  value?: string
  onValueChange?: (value: string) => void
  placeholder?: string
  className?: string
  disabled?: boolean
}

export function UniversityCombobox({
  value,
  onValueChange,
  placeholder = "Sélectionner votre université",
  className,
  disabled = false,
}: UniversityComboboxProps) {
  return (
    <Combobox
      options={CAMEROON_PRIVATE_UNIVERSITIES}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder="Rechercher une université ou un institut..."
      emptyMessage="Aucun établissement trouvé."
      className={className}
      disabled={disabled}
    />
  )
}
