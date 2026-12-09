import type { RosterFile } from "./format";

/**
 * A fictional sample roster (E1-03): one new section with its tutor, three students, their
 * guardians (one child with two households) and a teacher assignment. Every name, code,
 * phone and e-mail is invented (example.com, +519000009xx). Offered as downloads on
 * /admin/importar and used by the tests.
 */
export const SAMPLE_ROSTER: Record<RosterFile, string> = {
  personal: [
    "correo,nombre_completo,nombre_visible,rol,telefono,activo",
    "elena.ficticia@docentes.example.com,Elena Ficticia Prueba,Prof. Elena F.,tutor,+51900000901,si",
  ].join("\n"),
  secciones: [
    "seccion,etapa,grado,tutor_correo",
    "5.º A,global_primary,5.º de primaria,elena.ficticia@docentes.example.com",
  ].join("\n"),
  asignaciones: ["correo,seccion,area", "andres.tejada@docentes.example.com,5.º A,Inglés"].join(
    "\n",
  ),
  estudiantes: [
    "codigo,nombres,apellidos,fecha_nacimiento,seccion",
    "EST-9001,Inés,Ejemplo Uno,2016-04-11,5.º A",
    "EST-9002,Tomás,Ejemplo Dos,2016-09-02,5.º A",
    "EST-9003,Lía,Ejemplo Tres,2016-01-23,5.º A",
  ].join("\n"),
  apoderados: [
    "codigo,nombre_completo,nombre_preferido,telefono,correo",
    "APO-9001,Marta Ejemplo Uno,Marta,+51 900 000 911,marta.ejemplo@familias.example.com",
    "APO-9002,Raúl Ejemplo Dos,Raúl,+51900000912,",
    "APO-9003,Nora Ejemplo Tres,Nora,,nora.ejemplo@familias.example.com",
    "APO-9004,Iván Ejemplo Tres,Iván,+51900000914,ivan.ejemplo@familias.example.com",
  ].join("\n"),
  vinculos: [
    "codigo_apoderado,codigo_estudiante,relacion,hogar",
    "APO-9001,EST-9001,madre,1",
    "APO-9002,EST-9002,padre,1",
    "APO-9003,EST-9003,madre,1",
    "APO-9004,EST-9003,padre,2",
  ].join("\n"),
};
