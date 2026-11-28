export const MAX_RESOURCE_FILE_SIZE = 250 * 1024 * 1024; // 250 Mo
export const MAX_RESOURCE_FILE_SIZE_LABEL = "250 Mo";
export const MAX_RESOURCES_PER_FOLDER = 50;

export const BOOK_FILE_EXTENSIONS_REGEX = /\.(epub|mobi|prc|azw|azw3|djvu|djv|fb2|cbz|cbr)$/i;

export const ACCEPTED_RESOURCE_MIME_TYPES = [
  // Images
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",

  // Documents & Livres numériques (e-books)
  "application/pdf",
  "application/epub+zip",
  "application/x-mobipocket-ebook",
  "application/vnd.amazon.ebook",
  "application/vnd.amazon.mobi8-ebook",
  "image/vnd.djvu",
  "image/x-djvu",
  "application/x-fictionbook+xml",
  "application/vnd.comicbook+zip",
  "application/x-cbz",
  "application/vnd.comicbook-rar",
  "application/x-cbr",
  "application/rtf",
  "text/rtf",
  "application/x-tex",
  "text/x-tex",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.oasis.opendocument.text",
  "application/vnd.oasis.opendocument.spreadsheet",
  "application/vnd.oasis.opendocument.presentation",

  // Présentations
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",

  // Tableurs
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",

  // Code / texte
  "text/plain",
  "text/markdown",
  "text/x-python",
  "application/javascript",

  // Archives
  "application/zip",
  "application/x-zip-compressed",
  "application/x-zip",
  "application/vnd.rar",
  "application/x-7z-compressed",

  // Binaire générique (électronique / projets)
  "application/octet-stream",
  "application/acad",
  "application/dxf",
  "model/step",
  "model/iges",
  "model/stl",
] as const;

export const ACCEPTED_RESOURCE_FILE_EXTENSIONS =
  ".jpeg,.jpg,.png,.webp,.gif," +

  // Documents & Livres (e-books)
  ".pdf,.epub,.mobi,.prc,.azw,.azw3,.djvu,.djv,.fb2,.cbz,.cbr," +
  ".doc,.docx,.odt,.rtf,.tex,.txt,.md,.markdown," +

  // Présentations
  ".ppt,.pptx,.odp," +

  // Tableurs
  ".xls,.xlsx,.ods,.csv," +

  // Code
  ".c,.cpp,.h,.py,.java,.js,.ts," +

  // Electronique / simulation
  ".sch,.pcb,.brd,.kicad_sch,.kicad_pcb," +
  ".cir,.asc,.sp,.spice," +

  // CAO
  ".dwg,.dxf,.step,.stp,.iges,.igs,.stl,.sldprt,.sldasm," +

  // Embarqué
  ".ino,.hex,.elf,.bin," +

  // FPGA
  ".vhd,.v,.sv," +

  // Simulation
  ".slx,.mdl," +

  // Archives
  ".zip,.rar,.7z";
