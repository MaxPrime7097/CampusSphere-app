import { Combobox } from "@/components/ui/combobox";

interface SectorComboboxProps {
  value?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}

const SECTOR_LIST = [
  "Informatique & Technologies",
  "Télécommunications & Réseaux",
  "Intelligence Artificielle & Data",
  "Finance, Banque & Assurance",
  "Ingénierie & Industrie",
  "Énergie & Environnement",
  "BTP & Architecture",
  "Santé & Biotechnologie",
  "Éducation & Formation",
  "Conseil & Audit",
  "Marketing, Communication & Médias",
  "Commerce, Distribution & E-commerce",
  "Transport & Logistique",
  "Agro-industrie & Agriculture",
  "Droit & Services Juridiques",
  "Design, Arts & Culture",
  "Entrepreneuriat & Incubation",
  "Associatif, ONG & Impact Social",
  "Sport & Vie Étudiante",
  "Recherche & Sciences",
  "Hôtellerie, Tourisme & Événementiel",
  "Administration & Secteur Public",
] as const;

const SECTOR_OPTIONS = SECTOR_LIST.map((label) => ({
  value: label,
  label,
}));

export function SectorCombobox({
  value,
  onValueChange,
  placeholder = "Sélectionner un secteur d'activité",
  className,
  disabled = false,
}: SectorComboboxProps) {
  return (
    <Combobox
      options={SECTOR_OPTIONS}
      value={value}
      onValueChange={onValueChange}
      placeholder={placeholder}
      searchPlaceholder="Rechercher ou saisir un secteur..."
      emptyMessage="Aucun secteur correspondant."
      className={className}
      disabled={disabled}
      allowCustomValue={true}
    />
  );
}
