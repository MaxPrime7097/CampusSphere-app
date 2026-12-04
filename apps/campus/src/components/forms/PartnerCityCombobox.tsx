import { Combobox } from "@/components/ui/combobox";

interface PartnerCityComboboxProps {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

const CITY_LIST = [
  "Douala",
  "Yaoundé",
  "Bafoussam",
  "Buea",
  "Dschang",
  "Garoua",
  "Bamenda",
  "Maroua",
  "Ngaoundéré",
  "Kribi",
  "Limbe",
  "Bertoua",
  "Ebolowa",
  "Foumban",
  "Nkongsamba",
  "En ligne / Multi-campus",
] as const;

const CITY_OPTIONS = CITY_LIST.map((label) => ({
  value: label,
  label,
}));

export function PartnerCityCombobox({
  value,
  onValueChange,
  placeholder = "Sélectionner une ville",
  className,
  disabled = false,
}: PartnerCityComboboxProps) {
  return (
    <Combobox
      options={CITY_OPTIONS}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder="Rechercher ou saisir une ville..."
      emptyMessage="Aucune ville trouvée."
      className={className}
      disabled={disabled}
      allowCustomValue={true}
    />
  );
}
