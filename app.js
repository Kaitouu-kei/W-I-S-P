// Elementos globales
const $ = (id) => document.getElementById(id);
const btnAdd = $('btnAdd');
const baudRateSelect = $('baudRate');
const dataBitsSelect = $('dataBits');
const stopBitsSelect = $('stopBits');
const paritySelect = $('parity');
const flowControlSelect = $('flowControl');
const enablePassInput = $('enablePass');
const estadoGlobalEl = $('estadoGlobal');
const tabsEl = $('sesionTabs');
const sesionesEl = $('sesiones');
const modoBarraEl = $('modoBarra');
const btnModoPro = $('btnModoPro');
const btnModoLab = $('btnModoLab');
const modoAyudaEl = $('modoAyuda');
const toolbarEl = $('toolbar');
const sinSesionesEl = $('sinSesiones');

function mensajeSinSerial() {
    if (!window.isSecureContext) {
        return `Esta página se abrió por ${location.protocol}//${location.host}, que no es un contexto seguro. ` +
            'Web Serial solo funciona en HTTPS o en localhost.';
    }
    return 'Este navegador no soporta Web Serial. Usa Chrome o Edge.';
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Modo de trabajo: null, laboratorio, profesional
let modo = null;
const esLab = () => modo === 'laboratorio';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Prompt de IOS al final del buffer: Router>  Router#  Router(config-if)#
const PROMPT_RE = /(?:^|[\r\n])([A-Za-z0-9_.\-]+(?:\([\w\-\/]+\))?[>#])\s*$/;

//  Comandos de diagnóstico
//  c = comando (puede llevar parametros), d = descripción (tooltip)
const COMANDOS_DIAGNOSTICO = [
    {
        grupo: 'Estado del equipo', items: [
            { c: 'show version', d: 'Modelo, versión de IOS, uptime, memoria y motivo del último reinicio' },
            { c: 'show inventory', d: 'Módulos, tarjetas y números de serie' },
            { c: 'show clock', d: 'Hora del equipo (útil para correlacionar logs)' },
            { c: 'show processes cpu sorted', d: 'Procesos ordenados por uso de CPU' },
            { c: 'show processes memory sorted', d: 'Procesos ordenados por uso de memoria' },
            { c: 'show logging', d: 'Búfer de logs: caídas de enlaces, errores, cambios de vecinos' },
            { c: 'show users', d: 'Sesiones activas en consola y VTY' },
            { c: 'show running-config', d: 'Configuración activa' }
        ]
    },
    {
        grupo: 'Interfaces y enlaces (capa 1-2)', items: [
            { c: 'show ip interface brief', d: 'Estado y dirección IP de todas las interfaces' },
            { c: 'show interfaces status', d: 'Switch: estado, VLAN, dúplex y velocidad por puerto' },
            { c: 'show interfaces {interfaz}', d: 'Detalle de una interfaz: errores, colisiones, dúplex, carga' },
            { c: 'show interfaces counters errors', d: 'Switch: contadores de errores (FCS, runts, giants)' },
            { c: 'show interfaces description', d: 'Descripciones configuradas por interfaz' },
            { c: 'show interfaces trunk', d: 'Puertos troncales y VLAN permitidas' }
        ]
    },
    {
        grupo: 'Switching', items: [
            { c: 'show vlan brief', d: 'VLAN existentes y puertos asignados' },
            { c: 'show mac address-table', d: 'Tabla MAC: en qué puerto se aprendió cada dispositivo' },
            { c: 'show spanning-tree', d: 'Estado de STP: root bridge, puertos bloqueados' },
            { c: 'show etherchannel summary', d: 'Estado de los EtherChannel / LACP' },
            { c: 'show port-security', d: 'Resumen de seguridad de puertos y violaciones' },
            { c: 'show cdp neighbors detail', d: 'Vecinos Cisco con IP, modelo y puerto remoto' },
            { c: 'show lldp neighbors', d: 'Vecinos descubiertos por LLDP' }
        ]
    },
    {
        grupo: 'Enrutamiento y capa 3', items: [
            { c: 'show ip route', d: 'Tabla de enrutamiento' },
            { c: 'show ip protocols', d: 'Protocolos de enrutamiento activos y sus redes' },
            { c: 'show ip ospf neighbor', d: 'Vecinos OSPF y su estado (FULL, 2WAY, INIT…)' },
            { c: 'show ip eigrp neighbors', d: 'Vecinos EIGRP' },
            { c: 'show ip bgp summary', d: 'Sesiones BGP y prefijos recibidos' },
            { c: 'show ip arp', d: 'Tabla ARP: IP ↔ MAC' },
            { c: 'show standby brief', d: 'Estado HSRP (activo/standby)' },
            { c: 'show ip nat translations', d: 'Traducciones NAT activas' },
            { c: 'show access-lists', d: 'ACL con contadores de coincidencias' },
            { c: 'show ip dhcp binding', d: 'Direcciones entregadas por el servidor DHCP' },
            { c: 'show ip dhcp conflict', d: 'Conflictos de direcciones detectados por DHCP' }
        ]
    },
    {
        grupo: 'Conectividad', items: [
            { c: 'ping {destino}', d: 'Prueba de alcance ICMP hacia un destino' },
            { c: 'ping {destino} source {interfaz}', d: 'Ping usando como origen una interfaz específica' },
            { c: 'traceroute {destino}', d: 'Ruta salto a salto hacia el destino' },
            { c: 'show ip route {destino}', d: 'Ruta que usaría el equipo para llegar al destino' }
        ]
    }
];

// Etiquetas y valores por defecto de los parametros:
const PARAMS = {
    destino: 'IP o nombre de host de destino (ej. 8.8.8.8):',
    interfaz: 'Interfaz (ej. g0/0, vlan 10 o "range g0/1 - 4"):',
    interfaz_in: 'Interfaz interna, lado inside (ej. g0/0):',
    interfaz_out: 'Interfaz externa, lado outside (ej. g0/1):',
    rango: 'Rango de interfaces (ej. g0/5 - 24):',
    vlan: 'Número de VLAN (ej. 10):',
    vlans: ['VLAN permitidas (ej. 10,20,30 o all):', 'all'],
    nombre: 'Nombre:',
    texto: 'Texto (sin el carácter #):',
    dominio: 'Nombre de dominio (ej. lab.local):',
    usuario: 'Nombre de usuario:',
    clave: 'Contraseña o clave (quedará visible en la terminal y en el PDF de la sesión):',
    numero: 'Número (ej. 0):',
    ip: 'Dirección IP (ej. 192.168.1.1):',
    ipfin: 'Última dirección IP del rango:',
    ip_ini: 'Primera IP pública del pool:',
    ip_fin: 'Última IP pública del pool:',
    ip_in: 'IP privada (inside local):',
    ip_out: 'IP pública (inside global):',
    mascara: ['Máscara (ej. 255.255.255.0):', '255.255.255.0'],
    wildcard: ['Wildcard (ej. 0.0.0.255):', '0.0.0.255'],
    red: 'Dirección de red (ej. 192.168.1.0):',
    siguiente: 'Siguiente salto o interfaz de salida (ej. 10.0.0.2):',
    gateway: 'Puerta de enlace (ej. 192.168.1.1):',
    dns: 'Servidor DNS (ej. 8.8.8.8):',
    servidor: 'Dirección del servidor (ej. 192.168.1.10):',
    grupo: ['Número de grupo (ej. 1):', '1'],
    maximo: ['Máximo de direcciones MAC por puerto:', '2'],
    proceso: ['ID de proceso OSPF:', '1'],
    area: ['Área OSPF:', '0'],
    routerid: 'Router ID (ej. 1.1.1.1):',
    asn: 'Número de sistema autónomo (ej. 65001):',
    asnvecino: 'Sistema autónomo del vecino:',
    vecino: 'IP del vecino BGP:',
    prioridad: ['Prioridad HSRP:', '100'],
    acl: 'Número de ACL (ej. 10):',
    aclext: ['Número de ACL extendida (100-199):', '100'],
    lado: ['Lado NAT (inside u outside):', 'inside'],
    accion: ['Acción (permit o deny):', 'permit'],
    protocolo: ['Protocolo (ip, tcp, udp o icmp):', 'ip'],
    origen: ['Origen (any, o red + wildcard, ej. 192.168.1.0 0.0.0.255):', 'any'],
    dest_acl: ['Destino (ej. any, host 10.0.0.5 o "any eq 80"):', 'any'],
    sentido: ['Sentido (in o out):', 'in'],
    velocidad: ['Velocidad (10, 100, 1000 o auto):', 'auto'],
    duplex: ['Dúplex (full, half o auto):', 'auto'],
    peer: 'IP pública del equipo remoto (peer):',
    red_local: 'Red local (ej. 192.168.1.0):',
    wild_local: ['Wildcard de la red local:', '0.0.0.255'],
    red_remota: 'Red remota (ej. 192.168.2.0):',
    wild_remota: ['Wildcard de la red remota:', '0.0.0.255']
};

// Pide por cuadro de diálogo los parametros del comando (una vez por nombre)
function resolverParametros(cmds) {
    const nombres = [...new Set(cmds.flatMap((c) => [...c.matchAll(/\{(\w+)\}/g)].map((m) => m[1])))];
    const valores = {};
    for (const n of nombres) {
        const def = PARAMS[n];
        const [texto, porDefecto] = Array.isArray(def) ? def : [def || `Valor para ${n}:`, ''];
        const v = prompt(texto, porDefecto);
        if (!v || !v.trim()) return null;
        valores[n] = v.trim();
    }
    return cmds.map((c) => c.replace(/\{(\w+)\}/g, (_, n) => valores[n]));
}

// Router o switch, a partir de la salida de show version / show inventory
function detectarTipo(texto) {
    if (/\bWS-C\d|Catalyst|\bC(?:2950|2960|2970|3550|3560|3750|3650|3850|4500|6500|9200|9300|9400|9500)|\bIE-\d/i.test(texto)) return 'switch';
    if (/\bISR\d|\bCISCO\d{3,4}|^cisco\s+\d{3,4}\b|\bC(?:800|1800|1900|2800|2900|3800|3900)|\bASR\d|\bCSR\d|\bIOSv\b/im.test(texto)) return 'router';
    return 'desconocido';
}
//  Perfiles de botones
//    grupo.cfg  -> los comandos van dentro de "configure terminal" (… "end" al final)
//    grupo.todo -> muestra el botón "Aplicar todo" (con confirmación)
//    item: { c: 'comando' } o { l: 'etiqueta', cmds: [...] }, d = descripción, off = motivo si está desactivado
const PERFIL_SEGURIDAD_NAT = {
    grupo: 'NAT: temporizadores (router y switch)', cfg: true, todo: true,
    nota: 'Se aplican igual en router y switch. Los Catalyst de acceso (por ejemplo el 2960) no soportan NAT y responderán con error.',
    items: [
        { c: 'ip nat translation tcp-timeout 3600', d: 'Tiempo de vida de las traducciones TCP (segundos)' },
        { c: 'ip nat translation udp-timeout 300', d: 'Tiempo de vida de las traducciones UDP (segundos)' },
        { c: 'ip nat translation icmp-timeout 30', d: 'Tiempo de vida de las traducciones ICMP (segundos)' },
        { c: 'ip nat translation dns-timeout 10', d: 'Tiempo de vida de las traducciones DNS (segundos)' },
        { c: 'ip nat translation syn-timeout 5', d: 'Tiempo de espera para conexiones TCP a medio abrir (segundos)' }
    ]
};

const PERFIL_SEGURIDAD_VERIFICAR = {
    grupo: 'Verificar', cfg: false,
    items: [
        { c: 'show running-config | include service', d: 'Servicios activos o desactivados en la configuración' },
        { c: 'show running-config | section line', d: 'Configuración de consola y VTY' },
        { c: 'show ip ssh', d: 'Estado y versión de SSH' },
        { c: 'show login', d: 'Protección contra intentos de acceso fallidos' },
        { c: 'show ip nat statistics', d: 'Resumen de NAT y temporizadores' }
    ]
};

function gruposSeguridad(d) {
    const tipo = d ? d.tipo : 'desconocido';
    const grupos = [PERFIL_SEGURIDAD_NAT];

    if (tipo === 'switch') {
        const svis = (d.puertos || []).map((p) => p.nombre).filter((n) => /^vlan\d+$/i.test(n));
        const porSvi = (c) => svis.flatMap((v) => [`interface ${v}`, c, 'exit']);
        const sinSvi = svis.length ? '' : 'No se detectaron interfaces VLAN (SVI) en este switch';
        grupos.push({
            grupo: 'Switch: endurecimiento global', cfg: true, todo: true,
            nota: 'Si la versión de IOS no soporta alguno, el equipo mostrará un error y se continúa con el siguiente.',
            items: [
                { c: 'no service pad', d: 'Desactiva el ensamblador/desensamblador de paquetes X.25' },
                { c: 'service nagle', d: 'Agrupa paquetes TCP pequeños en sesiones interactivas' },
                { c: 'service tcp-keepalives-in', d: 'Cierra sesiones TCP entrantes que quedaron huérfanas' },
                { c: 'service timestamps debug datetime localtime', d: 'Fecha y hora local en los mensajes de debug' },
                { c: 'service timestamps log datetime localtime', d: 'Fecha y hora local en los logs' },
                { c: 'service password-encryption', d: 'Cifra (tipo 7) las contraseñas en texto claro de la configuración' },
                { c: 'no service tcp-small-servers', d: 'Desactiva servicios TCP pequeños (echo, chargen, discard, daytime)' },
                { c: 'no service udp-small-servers', d: 'Desactiva servicios UDP pequeños' },
                { c: 'no service finger', d: 'Desactiva el servicio finger' },
                { c: 'no service config', d: 'Evita cargar configuración remota al arrancar' },
                { c: 'no boot host', d: 'Evita el autoload de configuración por host' },
                { c: 'no boot network', d: 'Evita el autoload de configuración por red' },
                { c: 'no ip bootp server', d: 'Desactiva el servidor BOOTP' },
                { c: 'no ip finger', d: 'Desactiva el servidor finger' },
                { c: 'ip tcp synwait-time 10', d: 'Reduce el tiempo de espera de conexiones TCP a medio abrir' },
                { c: 'no logging console', d: 'No envía logs a la consola' },
                { c: 'no logging monitor', d: 'No envía logs a las sesiones VTY' },
                { c: 'no ip http server', d: 'Desactiva el servidor web HTTP' },
                { c: 'no ip http secure-server', d: 'Desactiva el servidor web HTTPS' }
            ]
        });
        grupos.push({
            grupo: 'Switch: interfaces VLAN (SVI)', cfg: true, todo: false,
            nota: 'Estos tres comandos son de interfaz, no globales: se aplican a cada SVI detectada' + (svis.length ? ` (${svis.join(', ')}).` : '.'),
            items: [
                { l: 'no ip redirects (todas las SVI)', cmds: porSvi('no ip redirects'), off: sinSvi, d: 'No envía mensajes ICMP redirect' },
                { l: 'no ip unreachables (todas las SVI)', cmds: porSvi('no ip unreachables'), off: sinSvi, d: 'No responde con ICMP unreachable' },
                { l: 'no ip proxy-arp (todas las SVI)', cmds: porSvi('no ip proxy-arp'), off: sinSvi, d: 'Desactiva el proxy ARP' },
                { l: 'Aplicar los tres a todas las SVI', cmds: svis.flatMap((v) => [`interface ${v}`, 'no ip redirects', 'no ip unreachables', 'no ip proxy-arp', 'exit']), off: sinSvi, d: 'Los tres comandos en cada interfaz VLAN' }
            ]
        });
    } else if (tipo === 'router') {
        grupos.push({
            grupo: 'Router: servicios y acceso (recomendado)', cfg: true, todo: true,
            nota: 'Recomendaciones para routers. Revisa cada una antes de aplicarla en un equipo en producción.',
            items: [
                { c: 'service password-encryption', d: 'Cifra (tipo 7) las contraseñas en texto claro de la configuración' },
                { c: 'no service pad', d: 'Desactiva PAD (X.25)' },
                { c: 'no service tcp-small-servers', d: 'Desactiva servicios TCP pequeños' },
                { c: 'no service udp-small-servers', d: 'Desactiva servicios UDP pequeños' },
                { c: 'service tcp-keepalives-in', d: 'Cierra sesiones TCP entrantes huérfanas' },
                { c: 'service timestamps debug datetime msec localtime show-timezone', d: 'Hora local con milisegundos en los debug' },
                { c: 'service timestamps log datetime msec localtime show-timezone', d: 'Hora local con milisegundos en los logs' },
                { c: 'no ip source-route', d: 'Rechaza paquetes con enrutamiento de origen (source routing)' },
                { c: 'no ip bootp server', d: 'Desactiva el servidor BOOTP' },
                { c: 'no ip http server', d: 'Desactiva el servidor web HTTP' },
                { c: 'no ip http secure-server', d: 'Desactiva el servidor web HTTPS' },
                { c: 'no ip domain-lookup', d: 'Evita que un comando mal escrito intente resolver DNS' },
                { c: 'ip tcp synwait-time 10', d: 'Reduce el tiempo de espera de conexiones TCP a medio abrir' },
                { c: 'ip ssh version 2', d: 'Solo SSH versión 2' },
                { c: 'login block-for 120 attempts 3 within 60', d: 'Bloquea el acceso 2 minutos tras 3 fallos en 60 s (fuerza bruta)' },
                { c: 'security passwords min-length 10', d: 'Largo mínimo de 10 caracteres para nuevas contraseñas' },
                { c: 'logging buffered 16384 informational', d: 'Guarda los logs en memoria (16 KB)' },
                { c: 'logging console critical', d: 'En consola solo logs críticos' },
                { c: 'banner motd #Acceso restringido. Solo personal autorizado.#', d: 'Aviso legal al ingresar' }
            ]
        });
        grupos.push({
            grupo: 'Router: líneas de acceso', cfg: true, todo: false,
            items: [
                { l: 'Consola: timeout y logging sincrónico', cmds: ['line console 0', 'exec-timeout 5 0', 'logging synchronous', 'exit'], d: 'Cierra la sesión de consola a los 5 min sin actividad' },
                { l: 'VTY: solo SSH y timeout', cmds: ['line vty 0 15', 'transport input ssh', 'exec-timeout 5 0', 'exit'], d: 'Cuidado: asegúrate de tener SSH funcionando antes, o perderás el acceso remoto' },
                { l: 'AUX: deshabilitar', cmds: ['line aux 0', 'no exec', 'transport input none', 'exit'], d: 'Deshabilita el puerto auxiliar (da error si el equipo no lo tiene)' }
            ]
        });
        grupos.push({
            grupo: 'Router: interfaces', cfg: true, todo: false,
            items: [
                { l: 'Endurecer interfaz…', cmds: ['interface {interfaz}', 'no ip redirects', 'no ip unreachables', 'no ip proxy-arp', 'no ip directed-broadcast', 'exit'], d: 'Desactiva redirects, unreachables, proxy ARP y directed broadcast' },
                { l: 'Interfaz WAN: uRPF y sin CDP…', cmds: ['interface {interfaz}', 'ip verify unicast source reachable-via rx', 'no cdp enable', 'exit'], d: 'Anti-spoofing (uRPF modo estricto) y no anunciar CDP hacia afuera' },
                { l: 'Apagar interfaces sin uso…', cmds: ['interface range {rango}', 'shutdown', 'exit'], d: 'Deja administrativamente abajo las interfaces que no se usan' }
            ]
        });
    } else {
        grupos.push({
            grupo: 'Tipo de equipo no detectado', cfg: true, todo: false,
            nota: 'No se pudo identificar si es router o switch. Presiona «Releer equipo» para ver los comandos específicos.',
            items: []
        });
    }
    grupos.push(PERFIL_SEGURIDAD_VERIFICAR);
    return grupos;
}

const COMANDOS_CONFIG = [
    {
        grupo: 'Básico', cfg: true, items: [
            { c: 'hostname {nombre}', d: 'Nombre del equipo' },
            { c: 'ip domain-name {dominio}', d: 'Dominio (necesario para generar llaves SSH)' },
            { c: 'no ip domain-lookup', d: 'Evita que un comando mal escrito intente resolver DNS' },
            { l: 'Banner MOTD…', cmds: ['banner motd #{texto}#'], d: 'Mensaje que se muestra al ingresar' },
            { c: 'enable secret {clave}', d: 'Contraseña del modo privilegiado. Quedará visible en la terminal y en el PDF de la sesión' },
            { l: 'Usuario local…', cmds: ['username {usuario} privilege 15 secret {clave}'], d: 'Crea un usuario con acceso total. La clave quedará visible en la terminal y en el PDF de la sesión' },
            { l: 'SSH: versión 2 y llaves RSA', cmds: ['ip ssh version 2', 'crypto key generate rsa modulus 2048'], d: 'Requiere hostname y dominio configurados. Si ya existen llaves, el equipo preguntará si las reemplaza: responde en la CLI' },
            { l: 'VTY: SSH con usuario local', cmds: ['line vty 0 15', 'transport input ssh', 'login local', 'exit'], d: 'Necesitas un usuario local y SSH funcionando, o perderás el acceso remoto' },
            { c: 'write memory', cfg: false, d: 'Guarda la configuración activa en la de inicio' }
        ]
    },
    {
        grupo: 'Interfaces e IP', cfg: true, items: [
            { l: 'IP en interfaz…', cmds: ['interface {interfaz}', 'ip address {ip} {mascara}', 'no shutdown', 'exit'], d: 'Asigna dirección IP y activa la interfaz' },
            { l: 'IP por DHCP…', cmds: ['interface {interfaz}', 'ip address dhcp', 'no shutdown', 'exit'], d: 'La interfaz obtiene su IP por DHCP' },
            { l: 'Descripción de interfaz…', cmds: ['interface {interfaz}', 'description {texto}', 'exit'], d: 'Texto descriptivo de la interfaz' },
            { l: 'Activar interfaz…', cmds: ['interface {interfaz}', 'no shutdown', 'exit'], d: 'no shutdown' },
            { l: 'Desactivar interfaz…', cmds: ['interface {interfaz}', 'shutdown', 'exit'], d: 'shutdown' },
            { l: 'Velocidad y dúplex…', cmds: ['interface {interfaz}', 'speed {velocidad}', 'duplex {duplex}', 'exit'], d: 'Fija velocidad y dúplex de la interfaz' },
            { l: 'Loopback…', cmds: ['interface loopback {numero}', 'ip address {ip} {mascara}', 'exit'], d: 'Crea una interfaz loopback con IP' },
            { l: 'Subinterfaz 802.1Q (router-on-a-stick)…', cmds: ['interface {interfaz}', 'no shutdown', 'exit', 'interface {interfaz}.{vlan}', 'encapsulation dot1Q {vlan}', 'ip address {ip} {mascara}', 'exit'], d: 'Enrutamiento entre VLAN con una subinterfaz por VLAN' }
        ]
    },
    {
        grupo: 'Switching', cfg: true, items: [
            { l: 'Crear VLAN…', cmds: ['vlan {vlan}', 'name {nombre}', 'exit'], d: 'Crea la VLAN con su nombre' },
            { l: 'Puerto de acceso…', cmds: ['interface {interfaz}', 'switchport mode access', 'switchport access vlan {vlan}', 'spanning-tree portfast', 'exit'], d: 'Puerto de acceso en una VLAN con PortFast. Para varios puertos escribe: range g0/1 - 4' },
            { l: 'Trunk…', cmds: ['interface {interfaz}', 'switchport mode trunk', 'switchport trunk allowed vlan {vlans}', 'exit'], d: 'En Catalyst 3560/3750 antes hay que ejecutar switchport trunk encapsulation dot1q' },
            { l: 'VLAN nativa del trunk…', cmds: ['interface {interfaz}', 'switchport trunk native vlan {vlan}', 'exit'], d: 'Cambia la VLAN nativa de un trunk' },
            { l: 'EtherChannel LACP (trunk)…', cmds: ['interface range {rango}', 'channel-group {grupo} mode active', 'exit', 'interface port-channel {grupo}', 'switchport mode trunk', 'exit'], d: 'LACP (802.3ad). En el otro extremo usa active o passive' },
            { l: 'EtherChannel PAgP (trunk)…', cmds: ['interface range {rango}', 'channel-group {grupo} mode desirable', 'exit', 'interface port-channel {grupo}', 'switchport mode trunk', 'exit'], d: 'PAgP (propietario de Cisco). En el otro extremo usa desirable o auto' },
            { l: 'EtherChannel capa 3…', cmds: ['interface range {rango}', 'no switchport', 'channel-group {grupo} mode active', 'exit', 'interface port-channel {grupo}', 'no switchport', 'ip address {ip} {mascara}', 'exit'], d: 'Port-channel enrutado con IP (switch capa 3)' },
            { l: 'Port-security…', cmds: ['interface {interfaz}', 'switchport mode access', 'switchport port-security', 'switchport port-security maximum {maximo}', 'switchport port-security violation restrict', 'switchport port-security mac-address sticky', 'exit'], d: 'Limita las MAC por puerto y las aprende de forma dinámica' },
            { l: 'SVI de administración…', cmds: ['interface vlan {vlan}', 'ip address {ip} {mascara}', 'no shutdown', 'exit', 'ip default-gateway {gateway}'], d: 'IP de gestión del switch y su puerta de enlace' },
            { c: 'spanning-tree mode rapid-pvst', d: 'Activa Rapid PVST+' },
            { c: 'spanning-tree vlan {vlan} root primary', d: 'Este switch como root bridge de la VLAN' },
            { l: 'Apagar puertos sin uso…', cmds: ['interface range {rango}', 'shutdown', 'exit'], d: 'Deja administrativamente abajo los puertos que no se usan' },
            { c: 'ip routing', d: 'Habilita el enrutamiento en un switch capa 3' }
        ]
    },
    {
        grupo: 'Enrutamiento', cfg: true, items: [
            { c: 'ip route {red} {mascara} {siguiente}', d: 'Ruta estática' },
            { l: 'Ruta por defecto…', cmds: ['ip route 0.0.0.0 0.0.0.0 {siguiente}'], d: 'Ruta estática por defecto' },
            { l: 'OSPF: anunciar red…', cmds: ['router ospf {proceso}', 'network {red} {wildcard} area {area}', 'exit'], d: 'Agrega una red a OSPF' },
            { l: 'OSPF: router-id…', cmds: ['router ospf {proceso}', 'router-id {routerid}', 'exit'], d: 'Fija el router-id (reinicia el proceso si ya hay vecinos)' },
            { l: 'OSPF: interfaz pasiva…', cmds: ['router ospf {proceso}', 'passive-interface {interfaz}', 'exit'], d: 'No envía hellos por la interfaz' },
            { l: 'OSPF: propagar ruta por defecto', cmds: ['router ospf {proceso}', 'default-information originate', 'exit'], d: 'Anuncia la ruta por defecto a los vecinos' },
            { l: 'EIGRP…', cmds: ['router eigrp {asn}', 'network {red} {wildcard}', 'no auto-summary', 'exit'], d: 'Agrega una red a EIGRP' },
            { l: 'RIPv2…', cmds: ['router rip', 'version 2', 'no auto-summary', 'network {red}', 'exit'], d: 'Agrega una red a RIP versión 2' },
            { l: 'BGP: vecino…', cmds: ['router bgp {asn}', 'neighbor {vecino} remote-as {asnvecino}', 'exit'], d: 'Define un vecino BGP' },
            { l: 'BGP: anunciar red…', cmds: ['router bgp {asn}', 'network {red} mask {mascara}', 'exit'], d: 'Anuncia una red por BGP' },
            { l: 'HSRP…', cmds: ['interface {interfaz}', 'standby {grupo} ip {ip}', 'standby {grupo} priority {prioridad}', 'standby {grupo} preempt', 'exit'], d: 'Puerta de enlace virtual redundante' }
        ]
    },
    {
        grupo: 'DHCP y servicios', cfg: true, items: [
            { l: 'DHCP: excluir direcciones…', cmds: ['ip dhcp excluded-address {ip} {ipfin}'], d: 'Reserva un rango que el servidor DHCP no entregará' },
            { l: 'DHCP: crear pool…', cmds: ['ip dhcp pool {nombre}', 'network {red} {mascara}', 'default-router {gateway}', 'dns-server {dns}', 'exit'], d: 'Servidor DHCP para una red' },
            { l: 'DHCP relay (ip helper)…', cmds: ['interface {interfaz}', 'ip helper-address {servidor}', 'exit'], d: 'Reenvía las solicitudes DHCP a otro servidor' },
            { c: 'ntp server {servidor}', d: 'Sincroniza la hora con un servidor NTP' },
            { c: 'logging host {servidor}', d: 'Envía los logs a un servidor syslog' }
        ]
    },
    {
        grupo: 'NAT y ACL', cfg: true, items: [
            { l: 'NAT overload (PAT) por interfaz…', cmds: ['interface {interfaz_in}', 'ip nat inside', 'exit', 'interface {interfaz_out}', 'ip nat outside', 'exit', 'access-list {acl} permit {red} {wildcard}', 'ip nat inside source list {acl} interface {interfaz_out} overload'], d: 'Sale a internet con la IP de la interfaz externa' },
            { l: 'NAT estático…', cmds: ['ip nat inside source static {ip_in} {ip_out}'], d: 'Traducción uno a uno. Marca antes las interfaces inside y outside' },
            { l: 'NAT dinámico con pool…', cmds: ['ip nat pool {nombre} {ip_ini} {ip_fin} netmask {mascara}', 'access-list {acl} permit {red} {wildcard}', 'ip nat inside source list {acl} pool {nombre}'], d: 'Traducción con un pool de IP públicas. Marca antes las interfaces inside y outside' },
            { l: 'Marcar interfaz NAT inside/outside…', cmds: ['interface {interfaz}', 'ip nat {lado}', 'exit'], d: 'Define el lado de la interfaz para NAT' },
            { l: 'ACL estándar…', cmds: ['access-list {acl} permit {red} {wildcard}'], d: 'Entrada de ACL estándar (permit)' },
            { l: 'ACL extendida…', cmds: ['access-list {aclext} {accion} {protocolo} {origen} {dest_acl}'], d: 'Entrada de ACL extendida numerada' },
            { l: 'Aplicar ACL a interfaz…', cmds: ['interface {interfaz}', 'ip access-group {acl} {sentido}', 'exit'], d: 'Aplica una ACL entrante o saliente' }
        ]
    },
    {
        grupo: 'VPN', cfg: true, items: [
            { l: 'Túnel GRE…', cmds: ['interface tunnel {numero}', 'ip address {ip} {mascara}', 'tunnel source {interfaz}', 'tunnel destination {destino}', 'exit'], d: 'Túnel GRE entre dos equipos' },
            { l: 'IPsec sitio a sitio (IKEv1, clave compartida)…', cmds: ['crypto isakmp policy 10', 'encryption aes 256', 'hash sha256', 'authentication pre-share', 'group 14', 'exit', 'crypto isakmp key {clave} address {peer}', 'crypto ipsec transform-set TS-VPN esp-aes 256 esp-sha256-hmac', 'exit', 'access-list {aclext} permit ip {red_local} {wild_local} {red_remota} {wild_remota}', 'crypto map CMAP 10 ipsec-isakmp', 'set peer {peer}', 'set transform-set TS-VPN', 'match address {aclext}', 'exit', 'interface {interfaz}', 'crypto map CMAP', 'exit'], d: 'VPN IPsec con AES-256, SHA-256 y DH grupo 14. La clave quedará visible en la terminal y en el PDF. Repite el equipo remoto con los datos invertidos' }
        ]
    },
    {
        grupo: 'Verificar lo configurado', cfg: false, items: [
            { c: 'show running-config', d: 'Configuración activa' },
            { c: 'show ip interface brief', d: 'Estado de las interfaces' },
            { c: 'show interfaces trunk', d: 'Trunks activos' },
            { c: 'show etherchannel summary', d: 'Estado de los EtherChannel' },
            { c: 'show ip route', d: 'Tabla de enrutamiento' },
            { c: 'show ip nat translations', d: 'Traducciones NAT activas' },
            { c: 'show crypto isakmp sa', d: 'Fase 1 de la VPN IPsec' },
            { c: 'show crypto ipsec sa', d: 'Fase 2 de la VPN IPsec' }
        ]
    }
];

const PERFILES = {
    diagnostico: { nombre: 'Diagnóstico', grupos: () => COMANDOS_DIAGNOSTICO },
    seguridad: { nombre: 'Seguridad', grupos: (d) => gruposSeguridad(d) },
    configuracion: { nombre: 'Configuración', grupos: () => COMANDOS_CONFIG }
};

//  Parsers (show version / show inventory / show ip interface brief)
function parsearVersion(t) {
    const f = (re, i = 1) => (t.match(re) || [])[i] || '—';
    const resumenPuertos = [];
    const re = /^\s*(\d+)\s+(.+?)\s+interfaces?\s*$/gim;
    let m;
    while ((m = re.exec(t))) resumenPuertos.push({ cantidad: m[1], tipo: m[2] });
    return {
        modelo: f(/^cisco\s+(?!IOS)(\S+)\s+\(/im),
        ios: f(/Version\s+([^\s,]+)/i),
        imagen: f(/System image file is "([^"]+)"/i),
        uptime: f(/uptime is (.+)$/im),
        serie: f(/Processor board ID\s+(\S+)/i),
        memoria: f(/with\s+(\S+)\s+bytes of memory/i),
        configRegister: f(/Configuration register is\s+(\S+)/i),
        resumenPuertos
    };
}

function parsearInventory(t) {
    const modulos = [];
    const re = /NAME:\s*"([^"]*)",\s*DESCR:\s*"([^"]*)"\s*\n\s*PID:\s*([^,]*?)\s*,\s*VID:\s*([^,]*?)\s*,\s*SN:\s*(\S*)/g;
    let m;
    while ((m = re.exec(t))) modulos.push({ nombre: m[1], descripcion: m[2], pid: m[3], vid: m[4], serie: m[5] });
    return modulos;
}

function parsearInterfaces(t) {
    const puertos = [];
    const re = /^(\S+)\s+(\S+)\s+(YES|NO)\s+(\S+)\s+(administratively down|up|down|deleted)\s+(up|down)\s*$/gim;
    let m;
    while ((m = re.exec(t))) puertos.push({ nombre: m[1], ip: m[2], metodo: m[4], estado: m[5], protocolo: m[6] });
    return puertos;
}

//  Exportar la sesión a PDF o RTF (sin librerías externas)
function aTextoPlano(bruto) {
    const limpio = bruto
        .replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '')
        .replace(/\x1b[()][0-9A-Za-z]/g, '')
        .replace(/\x1b./g, '');
    const lineas = [];
    let linea = [];
    let col = 0;
    for (const ch of limpio) {
        if (ch === '\n') { lineas.push(linea.join('').replace(/\s+$/, '')); linea = []; col = 0; }
        else if (ch === '\r') col = 0;
        else if (ch === '\b') { if (col > 0) col--; }
        else if (ch === '\t') linea[col++] = ch;
        else if (ch < ' ' || ch === '\x7f') { /* otros controles: se ignoran */ }
        else linea[col++] = ch;
    }
    lineas.push(linea.join('').replace(/\s+$/, ''));
    while (lineas.length && lineas[lineas.length - 1] === '') lineas.pop();
    return lineas.join('\n').replace(/ ?--More-- ?/g, '');
}

// PDF mínimo escrito a mano
function generarPDF(titulo, cabecera, cuerpo) {
    const ANCHO = 595, ALTO = 842, MARGEN = 40, FS = 8.5, LH = 10.5;
    const cols = Math.floor((ANCHO - 2 * MARGEN) / (0.6 * FS));
    const porPagina = Math.floor((ALTO - 2 * MARGEN - 10) / LH);

    // Solo Latin-1 imprimible (lo demás se reemplaza por "?")
    const latin1 = (t) => t.replace(/\t/g, '    ').replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
    const pdfStr = (t) => latin1(t).replace(/[()\\]/g, '\\$&')
        .replace(/[\x80-\xFF]/g, (c) => '\\' + c.charCodeAt(0).toString(8).padStart(3, '0'));

    const lineas = [];
    const agregar = (t) => {
        const l = latin1(t);
        if (!l.length) { lineas.push(''); return; }
        for (let i = 0; i < l.length; i += cols) lineas.push(l.slice(i, i + cols));
    };
    cabecera.forEach(agregar);
    lineas.push('', '-'.repeat(cols), '');
    cuerpo.split('\n').forEach(agregar);

    const paginas = [];
    for (let i = 0; i < lineas.length; i += porPagina) paginas.push(lineas.slice(i, i + porPagina));
    if (!paginas.length) paginas.push(['']);

    const objs = [];
    objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objs[2] = `<< /Type /Pages /Kids [${paginas.map((_, i) => `${4 + 2 * i} 0 R`).join(' ')}] /Count ${paginas.length} >>`;
    objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>';
    paginas.forEach((pl, i) => {
        const pie = `${titulo} - Pagina ${i + 1} de ${paginas.length}`;
        const contenido =
            `BT\n/F1 ${FS} Tf\n${LH} TL\n${MARGEN} ${ALTO - MARGEN} Td\n` +
            pl.map((l) => `(${pdfStr(l)}) Tj T*`).join('\n') +
            `\nET\nBT\n/F1 8 Tf\n${MARGEN} 22 Td\n(${pdfStr(pie)}) Tj\nET\n`;
        objs[4 + 2 * i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`;
        objs[5 + 2 * i] = `<< /Length ${contenido.length} >>\nstream\n${contenido}endstream`;
    });

    let out = '%PDF-1.4\n';
    const offs = [];
    for (let n = 1; n < objs.length; n++) {
        offs[n] = out.length;
        out += `${n} 0 obj\n${objs[n]}\nendobj\n`;
    }
    const xref = out.length;
    out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` +
        offs.slice(1).map((o) => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
        `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return new Blob([out], { type: 'application/pdf' });
}

// RTF con fuente monoespaciada; los caracteres no ASCII se escriben como \uN?
function generarRTF(titulo, cabecera, cuerpo) {
    const rtfEsc = (t) => {
        let o = '';
        for (let i = 0; i < t.length; i++) {
            const c = t.charCodeAt(i);
            const ch = t[i];
            if (ch === '\\' || ch === '{' || ch === '}') o += '\\' + ch;
            else if (ch === '\t') o += '\\tab ';
            else if (c < 32 || c === 127) continue;
            else if (c < 128) o += ch;
            else o += '\\u' + (c > 32767 ? c - 65536 : c) + '?';
        }
        return o;
    };
    let rtf = '{\\rtf1\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fmodern\\fcharset0 Courier New;}}' +
        '\\paperw11906\\paperh16838\\margl850\\margr850\\margt850\\margb850\\f0\\fs18\n';
    rtf += '{\\b\\fs24 ' + rtfEsc(titulo) + '}\\par\n';
    cabecera.forEach((l) => { rtf += rtfEsc(l) + '\\par\n'; });
    rtf += '\\par\n';
    cuerpo.split('\n').forEach((l) => { rtf += rtfEsc(l) + '\\par\n'; });
    return new Blob([rtf + '}'], { type: 'application/rtf' });
}

function descargarBlob(blob, nombre) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

//  Sesión serial 
class SesionSerial {
    constructor(port, config, enablePass, numero) {
        this.port = port;
        this.config = config;                  //  baudRate, dataBits, stopBits, parity, flujo 
        this.baudRate = config.baudRate;
        this.flujo = config.flujo;             // 'none' | 'hardware' | 'xonxoff' 
        this.xoffPausado = false;              // el equipo envió XOFF: se detiene la escritura hasta recibir XON
        this.colaEscritura = Promise.resolve();// las escrituras se encadenan para mantener el orden
        this.enablePass = enablePass;
        this.nombre = `Equipo ${numero}`;
        this.nombrePersonalizado = false;

        this.encoder = new TextEncoder();
        this.decoder = new TextDecoder();      // con stream:true es stateful -> uno por sesión
        this.reader = null;
        this.writer = null;
        this.inputListener = null;
        this.keepReading = false;
        this.readLoopPromise = null;
        this.capture = null;                   // si no es null, la salida NO va a la terminal
        this.dispositivo = null;

        this.registro = '';                    // todo lo que se vio en la terminal (para exportar)
        this.enviando = false;                 // hay un envío de líneas en curso
        this.perfil = 'diagnostico';           // perfil de botones activo en esta pestaña
        this.colaRx = '';                      // últimos caracteres mostrados (para conocer el prompt actual)
        this.abortar = false;
        this.ultimoDato = 0;                   // marca de tiempo del último byte recibido

        this.abierta = false;
        this.escaneando = false;
        this.cerrada = false;
        this.desconectada = false;

        this.crearUI();
    }

    //  Interfaz de la sesión 
    crearUI() {
        // Pestaña superior
        this.tabEl = document.createElement('div');
        this.tabEl.className = 'stab';
        this.tabEl.setAttribute('role', 'tab');
        this.tabEl.tabIndex = 0;
        const info = this.port.getInfo ? this.port.getInfo() : {};
        this.tabEl.title = info.usbVendorId
            ? `USB ${info.usbVendorId.toString(16)}:${(info.usbProductId || 0).toString(16)} — doble clic para renombrar`
            : 'Puerto serial — doble clic para renombrar';
        this.tabNombreEl = document.createElement('span');
        this.tabNombreEl.className = 'stab-nombre';
        this.tabNombreEl.textContent = this.nombre;
        this.tabCerrarEl = document.createElement('button');
        this.tabCerrarEl.className = 'stab-cerrar';
        this.tabCerrarEl.title = 'Desconectar y cerrar';
        this.tabCerrarEl.textContent = '×';
        this.tabEl.append(this.tabNombreEl, this.tabCerrarEl);
        tabsEl.appendChild(this.tabEl);

        this.tabEl.addEventListener('click', () => activarSesion(this));
        this.tabEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') activarSesion(this); });
        this.tabNombreEl.addEventListener('dblclick', () => {
            const n = prompt('Nombre de la pestaña:', this.nombre);
            if (n && n.trim()) { this.renombrar(n.trim()); this.nombrePersonalizado = true; }
        });
        this.tabCerrarEl.addEventListener('click', (e) => { e.stopPropagation(); quitarSesion(this); });

        // Contenido
        this.root = document.createElement('div');
        this.root.className = 'sesion';
        this.root.innerHTML = `
            <div class="sesion-barra">
                <div class="subtabs">
                    <button class="subtab" data-vista="cli">CLI</button>
                    <button class="subtab" data-vista="equipo">Estatus</button>
                </div>
                <span class="estado"></span>
                <button class="btn-releer" disabled>Releer equipo</button>
            </div>
            <div class="vista vista-equipo"><div class="panel"></div></div>
            <div class="vista vista-cli">
                <details class="comandos" open>
                    <summary class="comandos-resumen">Inyección de comandos</summary>
                    <div class="comandos-cuerpo">
                        <div class="perfiles">
                            <span class="perfiles-titulo">Perfil:</span>
                            <button class="perfil activa" data-perfil="diagnostico">Diagnóstico</button>
                            <button class="perfil" data-perfil="seguridad">Seguridad</button>
                            <button class="perfil" data-perfil="configuracion">Configuración</button>
                        </div>
                        <div class="comandos-grupos"></div>
                    </div>
                </details>
                <div class="herramientas">
                    <button class="btn-copiar" title="Copia el texto seleccionado en la terminal (Ctrl+Shift+C)">Copiar selección</button>
                    <button class="btn-pegar" title="Pega el portapapeles en el equipo (Ctrl+V)">Pegar</button>
                    <span class="separador"></span>
                    <button class="btn-pdf" title="Guarda todo lo mostrado en la terminal">Guardar sesión (PDF)</button>
                    <button class="btn-rtf" title="Guarda todo lo mostrado en la terminal">Guardar sesión (RTF)</button>
                    <button class="btn-backup" title="Ejecuta show running-config y guarda la configuración en un PDF">Exportar Back-up</button>
                    <span class="separador"></span>
                    <button class="btn-detener" disabled>Detener envío</button>
                    <span class="progreso"></span>
                </div>
                <details class="script">
                    <summary>Script de comandos (pegar texto o cargar un .txt)</summary>
                    <textarea class="script-texto" rows="8" spellcheck="false" placeholder="Un comando por línea. Ejemplo:&#10;configure terminal&#10;interface g0/0&#10;no shutdown&#10;end"></textarea>
                    <div class="script-opciones">
                        <input type="file" class="script-archivo" accept=".txt,text/plain">
                        <label><input type="checkbox" class="chk-omitir" checked> Omitir líneas vacías y comentarios (!)</label>
                        <label><input type="checkbox" class="chk-auto"> Enviar al cargar el archivo</label>
                        <label>Pausa <input type="number" class="pausa" value="300" min="50" max="5000" step="50"> ms</label>
                        <button class="btn-enviar-script" disabled>Enviar script</button>
                    </div>
                </details>
                <div class="terminal-container"></div>
            </div>`;
        sesionesEl.appendChild(this.root);

        this.estadoEl = this.root.querySelector('.estado');
        this.panelEl = this.root.querySelector('.panel');
        this.comandosEl = this.root.querySelector('.comandos');
        this.gruposEl = this.root.querySelector('.comandos-grupos');
        this.termEl = this.root.querySelector('.terminal-container');
        this.btnRelear = this.root.querySelector('.btn-releer');

        this.root.querySelectorAll('.subtab').forEach((b) =>
            b.addEventListener('click', () => this.mostrarVista(b.dataset.vista)));
        this.btnRelear.addEventListener('click', () => this.escanear());

        this.btnCopiar = this.root.querySelector('.btn-copiar');
        this.btnPegar = this.root.querySelector('.btn-pegar');
        this.btnPdf = this.root.querySelector('.btn-pdf');
        this.btnRtf = this.root.querySelector('.btn-rtf');
        this.btnBackup = this.root.querySelector('.btn-backup');
        this.btnDetener = this.root.querySelector('.btn-detener');
        this.progresoEl = this.root.querySelector('.progreso');
        this.scriptEl = this.root.querySelector('.script-texto');
        this.archivoEl = this.root.querySelector('.script-archivo');
        this.chkOmitir = this.root.querySelector('.chk-omitir');
        this.chkAuto = this.root.querySelector('.chk-auto');
        this.pausaEl = this.root.querySelector('.pausa');
        this.btnEnviarScript = this.root.querySelector('.btn-enviar-script');

        this.btnCopiar.addEventListener('click', () => this.copiarSeleccion());
        this.btnPegar.addEventListener('click', () => this.pegarDesdePortapapeles());
        this.btnPdf.addEventListener('click', () => this.guardarSesion('pdf'));
        this.btnRtf.addEventListener('click', () => this.guardarSesion('rtf'));
        this.btnBackup.addEventListener('click', () => this.exportarBackup());
        this.btnDetener.addEventListener('click', () => { this.abortar = true; });
        this.btnEnviarScript.addEventListener('click', () => this.enviarScript());
        this.scriptEl.addEventListener('input', () => this.actualizarControles());
        this.archivoEl.addEventListener('change', () => this.cargarArchivo());

        this.root.querySelectorAll('.perfil').forEach((b) =>
            b.addEventListener('click', () => this.cambiarPerfil(b.dataset.perfil)));
        this.renderComandos();

        // xterm debe abrirse con su contenedor visible (activarSesion lo oculta después)
        this.termAbierto = false;
        this.mostrarVista('cli');
        this.term = new Terminal({ cursorBlink: true, theme: { background: '#000000' } });
        this.fit = window.FitAddon ? new FitAddon.FitAddon() : null;   // ajusta filas/columnas al área negra
        if (this.fit) this.term.loadAddon(this.fit);
        this.term.open(this.termEl);
        this.termAbierto = true;
        this.ajustar();
        if (window.ResizeObserver) new ResizeObserver(() => this.ajustar()).observe(this.termEl);

        // Copiar con Ctrl+C (si hay selección) o Ctrl+Shift+C; si no, Ctrl+C va al equipo como interrupción
        this.term.attachCustomKeyEventHandler((e) => {
            if (e.type !== 'keydown') return true;
            const k = e.key.toLowerCase();
            const mod = e.ctrlKey || e.metaKey;
            if (mod && k === 'c' && (e.shiftKey || this.term.hasSelection())) {
                e.preventDefault();
                this.copiarSeleccion();
                return false;
            }
            if (mod && k === 'v') return false;     // lo resuelve el evento 'paste' de abajo
            return true;
        });
        // Todo pegado (Ctrl+V, clic derecho, Shift+Insert) pasa por pegarTexto, con pausa entre líneas
        this.termEl.addEventListener('paste', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const t = e.clipboardData && e.clipboardData.getData('text');
            if (t) this.pegarTexto(t);
        }, true);
        this.mostrarVista(esLab() ? 'cli' : 'equipo');   // laboratorio siempre inicia en CLI
        this.panelEl.innerHTML = '<p class="vacio">Abriendo puerto…</p>';
        this.actualizarControles();
    }

    // Perfiles y botones de comandos
    cambiarPerfil(perfil) {
        if (!PERFILES[perfil] || this.perfil === perfil) return;
        this.perfil = perfil;
        this.renderComandos();
    }

    renderComandos() {
        this.root.querySelectorAll('.perfil').forEach((b) => b.classList.toggle('activa', b.dataset.perfil === this.perfil));
        this.gruposEl.innerHTML = '';

        PERFILES[this.perfil].grupos(this.dispositivo).forEach((g) => {
            const grupo = document.createElement('div');
            grupo.className = 'grupo';
            const titulo = document.createElement('span');
            titulo.className = 'grupo-titulo';
            titulo.textContent = g.grupo;
            grupo.appendChild(titulo);
            const botones = document.createElement('div');   // columna de botones: al ajustarse de línea mantienen el mismo margen
            botones.className = 'grupo-botones';
            grupo.appendChild(botones);

            g.items.forEach((it) => {
                const cmds = it.cmds || [it.c];
                const cfg = it.cfg ?? g.cfg ?? false;
                const btn = document.createElement('button');
                btn.textContent = it.l || cmds[0].replace(/\{\w+\}/g, '…');
                // El botón tiene tamaño fijo y puede recortar el texto: el tooltip muestra el texto completo
                btn.title = btn.textContent + (it.off || it.d ? '\n' + (it.off || it.d) : '');
                btn.dataset.off = it.off ? '1' : '0';
                btn.disabled = true;
                btn.addEventListener('click', async () => {
                    if (esLab() || it.off) return;
                    const resueltos = resolverParametros(cmds);
                    if (!resueltos) return;
                    this.mostrarVista('cli');
                    await this.enviarComandos(resueltos, cfg);
                });
                botones.appendChild(btn);
            });

            if (g.todo && g.items.length) {
                const todo = document.createElement('button');
                todo.className = 'btn-todo';
                todo.textContent = `Aplicar todo (${g.items.length})`;
                todo.title = 'Envía todos los comandos de este grupo, uno tras otro';
                todo.dataset.off = '0';
                todo.disabled = true;
                todo.addEventListener('click', async () => {
                    if (esLab()) return;
                    const resueltos = resolverParametros(g.items.filter((it) => !it.off).flatMap((it) => it.cmds || [it.c]));
                    if (!resueltos) return;
                    if (!confirm(`Se enviarán ${resueltos.length} comandos al equipo «${this.nombre}». ¿Continuar?`)) return;
                    this.mostrarVista('cli');
                    await this.enviarComandos(resueltos, g.cfg ?? false);
                });
                botones.appendChild(todo);
            }

            if (g.nota) {
                const nota = document.createElement('p');
                nota.className = 'grupo-nota';
                nota.textContent = g.nota;
                grupo.appendChild(nota);
            }
            this.gruposEl.appendChild(grupo);
        });
        this.actualizarControles();
    }

    mostrarVista(v) {
        this.vistaActual = v;
        this.root.querySelectorAll('.subtab').forEach((b) => b.classList.toggle('activa', b.dataset.vista === v));
        this.root.querySelector('.vista-equipo').hidden = v !== 'equipo';
        this.root.querySelector('.vista-cli').hidden = v !== 'cli';
        if (v === 'cli' && this.termAbierto) {
            this.ajustar();
            this.term.refresh(0, this.term.rows - 1);
            this.term.focus();
        }
    }

    // Hace que la terminal ocupe todo el recuadro negro
    ajustar() {
        if (!this.fit || !this.termAbierto || this.root.hidden || this.vistaActual !== 'cli') return;
        try { this.fit.fit(); } catch { }
    }

    renombrar(nombre) {
        this.nombre = nombre;
        this.tabNombreEl.textContent = nombre;
    }

    setEstado(texto, tipo = '') {
        this.estadoEl.textContent = texto;
        this.estadoEl.className = 'estado ' + tipo;
    }

    get pausa() {
        return Math.min(5000, Math.max(50, parseInt(this.pausaEl.value, 10) || 300));
    }

    actualizarControles() {
        const listo = !!this.writer && !this.capture && !this.escaneando && !this.desconectada && !this.cerrada;
        const libre = listo && !this.enviando;
        const inyeccion = libre && !esLab();     // en modo laboratorio la inyección de comandos está desactivada
        this.gruposEl.querySelectorAll('button').forEach((b) => (b.disabled = !inyeccion || b.dataset.off === '1'));
        this.btnRelear.disabled = !libre;
        this.btnPegar.disabled = !libre;
        this.btnBackup.disabled = !libre;
        this.btnEnviarScript.disabled = !inyeccion || !this.scriptEl.value.trim();
        this.btnDetener.disabled = !this.enviando;
    }

    // Registro de lo mostrado en la terminal
    registrar(texto) {
        this.registro += texto;
        if (this.registro.length > 3000000) this.registro = this.registro.slice(-2000000);
    }

    escribirTerm(texto) {
        this.term.write(texto);
        this.registrar(texto);
    }

    // Puerto: abrir / cerrar
    async abrir() {
        // Web Serial solo admite: 7/8 bits de datos, 1/2 bits de parada, paridad none/even/odd y flujo none/hardware..
        await this.port.open({
            baudRate: this.config.baudRate,
            dataBits: this.config.dataBits,
            stopBits: this.config.stopBits,
            parity: this.config.parity,
            flowControl: this.flujo === 'hardware' ? 'hardware' : 'none'
        });   // lanza error si ya está abierto en otra pestaña/app
        this.abierta = true;
        this.writer = this.port.writable.getWriter();

        this.escribirTerm('Terminal del equipo.\r\n');
        this.escribirTerm(`\x1b[32m[Conectado: ${this.descripcionConfig()}]\x1b[0m\r\n`);

        this.inputListener = this.term.onData((data) => {
            if (this.capture || !this.writer) return;     // mientras se detecta, se ignora el teclado
            this.escribir(data).catch(() => {});
        });

        // Activar la captura ANTES de empezar a leer para no perder bytes
        this.capture = { buffer: '', waiter: null, cancel: null };
        this.keepReading = true;
        this.readLoopPromise = this.bucleLectura();
        await this.escanear();
    }

    async cerrar() {
        this.cerrada = true;
        this.abortar = true;
        this.keepReading = false;
        if (this.capture && this.capture.cancel) this.capture.cancel();
        this.capture = null;
        try { if (this.inputListener) this.inputListener.dispose(); } catch { }
        try { if (this.reader) await this.reader.cancel(); } catch { }
        try { if (this.readLoopPromise) await this.readLoopPromise; } catch { }
        try { if (this.writer) { this.writer.releaseLock(); this.writer = null; } } catch { }
        try { if (this.abierta) { await this.port.close(); this.abierta = false; } } catch { }
        try { this.term.dispose(); } catch { }
    }

    perdioConexion() {
        if (this.desconectada || this.cerrada) return;
        this.desconectada = true;
        this.keepReading = false;
        if (this.capture && this.capture.cancel) this.capture.cancel();
        this.setEstado('Cable desconectado', 'error');
        this.abortar = true;
        this.escribirTerm('\r\n\x1b[31m[Se perdió la conexión con el equipo]\x1b[0m\r\n');
        this.actualizarControles();
        this.tabEl.classList.add('caida');
    }

    // Capa serial 
    escribir(texto) {
        const p = this.colaEscritura.then(async () => {
            await this.esperarXon();
            if (!this.writer) throw new Error('Puerto no disponible');
            await this.writer.write(this.encoder.encode(texto));
        });
        this.colaEscritura = p.catch(() => {});
        return p;
    }

    // Control de flujo por software: si el equipo mandó XOFF (0x13), se espera su XON (0x11)
    async esperarXon() {
        if (this.flujo !== 'xonxoff') return;
        const t0 = Date.now();
        while (this.xoffPausado && !this.cerrada && !this.desconectada) {
            if (Date.now() - t0 > 10000) { this.xoffPausado = false; break; }   // por seguridad
            await sleep(20);
        }
    }

    descripcionConfig() {
        const c = this.config;
        const par = { none: 'N', even: 'E', odd: 'O' }[c.parity];
        const flujo = { none: 'sin control de flujo', hardware: 'RTS/CTS', xonxoff: 'XON/XOFF' }[this.flujo];
        return `${c.baudRate} baudios, ${c.dataBits}${par}${c.stopBits}, ${flujo}`;
    }

    manejarEntrada(texto) {
        if (this.capture) {
            this.capture.buffer += texto;
            if (/--More--\s*$/.test(this.capture.buffer)) this.escribir(' ').catch(() => {});
            if (this.capture.waiter) this.capture.waiter();
        } else {
            this.ultimoDato = Date.now();
            this.colaRx = (this.colaRx + texto).slice(-300);
            this.escribirTerm(texto);
        }
    }

    async bucleLectura() {
        while (this.port.readable && this.keepReading) {
            this.reader = this.port.readable.getReader();
            try {
                while (true) {
                    const { value, done } = await this.reader.read();
                    if (done) break;
                    let datos = value;
                    if (this.flujo === 'xonxoff' && (value.includes(0x13) || value.includes(0x11))) {
                        const sal = [];
                        for (const b of value) {
                            if (b === 0x13) this.xoffPausado = true;        // XOFF: pausar
                            else if (b === 0x11) this.xoffPausado = false;  // XON: reanudar
                            else sal.push(b);
                        }
                        datos = Uint8Array.from(sal);
                    }
                    this.manejarEntrada(this.decoder.decode(datos, { stream: true }));
                }
            } catch (error) {
                console.error('Error de lectura:', error);
                const inesperado = this.keepReading;
                this.keepReading = false;
                if (inesperado) this.perdioConexion();
            } finally {
                this.reader.releaseLock();
            }
        }
    }

    esperar(condicion, ms) {
        const cap = this.capture;
        return new Promise((resolve, reject) => {
            const timer = setTimeout(() => {
                cap.waiter = null; cap.cancel = null;
                reject(new Error('Tiempo de espera agotado'));
            }, ms);
            const revisar = () => {
                if (condicion(cap.buffer)) {
                    clearTimeout(timer);
                    cap.waiter = null; cap.cancel = null;
                    resolve(cap.buffer);
                }
            };
            cap.waiter = revisar;
            cap.cancel = () => {
                clearTimeout(timer);
                cap.waiter = null; cap.cancel = null;
                reject(new Error('Sesión cerrada'));
            };
            revisar();
        });
    }

    async ejecutar(cmd, ms = 15000) {
        this.capture.buffer = '';
        await this.escribir(cmd + '\r');
        const limite = Date.now() + ms;
        for (;;) {
            await this.esperar((b) => PROMPT_RE.test(b), Math.max(1000, limite - Date.now()));
            const largo = this.capture.buffer.length;
            await sleep(150);                                  
            if (this.capture.buffer.length === largo) break;
        }
        return this.limpiarSalida(this.capture.buffer);
    }

    limpiarSalida(bruto) {
        const t = bruto
            .replace(/ ?--More-- ?/g, '')
            .replace(/\x08+ *\x08*/g, '')
            .replace(/\r\n?/g, '\n');
        const lineas = t.split('\n');
        lineas.shift();   // eco del comando
        lineas.pop();     // prompt
        return lineas.join('\n').trim();
    }

    // Deja el equipo en modo privilegiado (#)
    async prepararSesion() {
        const inicio = Date.now();
        let intentosEnable = 0;
        this.capture.buffer = '';
        await this.escribir('\r');

        while (Date.now() - inicio < 30000) {
            let b;
            try {
                b = await this.esperar(
                    (x) => /(\[yes\/no\]:?|Press RETURN to get started!?|Username:|Password:)\s*$/i.test(x) || PROMPT_RE.test(x),
                    4000
                );
            } catch (e) {
                if (this.cerrada || this.desconectada) throw e;
                this.capture.buffer = '';
                await this.escribir('\r');   // despertar al equipo
                continue;
            }

            if (/\[yes\/no\]:?\s*$/i.test(b)) { this.capture.buffer = ''; await this.escribir('no\r'); continue; }
            if (/Press RETURN to get started!?\s*$/i.test(b)) { this.capture.buffer = ''; await this.escribir('\r'); continue; }
            if (/Username:\s*$/i.test(b) || /Password:\s*$/i.test(b)) {
                await this.escribir('\r');
                throw new Error('El equipo pide usuario/contraseña de consola. Ingresa manualmente en la pestaña CLI.');
            }

            const m = b.match(PROMPT_RE);
            if (!m) continue;
            const prompt = m[1];

            if (prompt.includes('(')) { this.capture.buffer = ''; await this.escribir('end\r'); continue; }
            if (prompt.endsWith('>')) {
                if (++intentosEnable > 2) throw new Error('No se pudo entrar a modo privilegiado (revisa la contraseña enable).');
                this.capture.buffer = '';
                await this.escribir('enable\r');
                const r = await this.esperar((x) => /Password:\s*$/i.test(x) || PROMPT_RE.test(x), 5000);
                if (/Password:\s*$/i.test(r)) {
                    if (!this.enablePass) {
                        await this.escribir('\r');
                        throw new Error('El equipo pide contraseña enable. Escríbela en el campo "Enable" y agrega el equipo de nuevo.');
                    }
                    this.capture.buffer = '';
                    await this.escribir(this.enablePass + '\r');
                }
                continue;
            }
            return prompt;
        }
        throw new Error('No se obtuvo un prompt del equipo (¿baud rate correcto?).');
    }

    // Detección del equipo
    async detectar() {
        const prompt = await this.prepararSesion();
        await this.ejecutar('terminal length 0');

        const crudo = {
            version: await this.ejecutar('show version', 20000),
            inventory: await this.ejecutar('show inventory'),
            interfaces: await this.ejecutar('show ip interface brief')
        };
        return {
            hostname: prompt.replace(/[>#]$/, ''),
            tipo: detectarTipo(crudo.version + '\n' + crudo.inventory),
            ...parsearVersion(crudo.version),
            modulos: parsearInventory(crudo.inventory),
            puertos: parsearInterfaces(crudo.interfaces),
            crudo
        };
    }

    async escanear() {
        if (this.escaneando || this.cerrada || this.desconectada || !this.writer) return;
        this.escaneando = true;
        this.setEstado('Detectando equipo…', 'trabajando');
        this.panelEl.innerHTML = '<p class="vacio">Leyendo show version, show inventory y show ip interface brief…</p>';
        if (!esLab()) this.mostrarVista('equipo');   // en laboratorio se queda en la pestaña actual (CLI)
        this.capture = this.capture || { buffer: '', waiter: null, cancel: null };
        this.actualizarControles();
        try {
            this.dispositivo = await this.detectar();
            this.renderComandos();                 // los perfiles dependen del tipo (router o switch)
            this.renderEquipo(this.dispositivo);
            this.setEstado(`Equipo detectado: ${this.dispositivo.hostname}`, 'ok');
            if (!this.nombrePersonalizado) this.renombrar(this.dispositivo.hostname);
        } catch (error) {
            if (!this.cerrada && !this.desconectada) {
                this.panelEl.innerHTML = `<p class="vacio error">No se pudo leer el equipo: ${esc(error.message)}<br>Aun así puedes usar la pestaña CLI.</p>`;
                this.setEstado('Sin datos del equipo', 'error');
            }
        } finally {
            this.capture = null;                 
            this.escaneando = false;
            if (!this.cerrada) reducirBarraModos();
            if (!this.cerrada && !this.desconectada) {
                this.actualizarControles();
                try { await this.escribir('\r'); } catch { }   
            }
        }
    }

    //  Inyección de comandos 
    // Espera a que el equipo deje de enviar datos durante `idle` ms 
    async esperarReposo(idle, max = 20000) {
        const t0 = Date.now();
        this.ultimoDato = t0;
        while (Date.now() - this.ultimoDato < idle) {
            if (this.abortar || this.desconectada || this.cerrada || Date.now() - t0 > max) break;
            await sleep(25);
        }
    }

    // items: [{ t: 'texto', enter: true|false }]
    async enviarItems(items) {
        if (!this.writer || this.capture || this.desconectada || this.enviando || !items.length) return;
        const pausa = this.pausa;
        this.enviando = true;
        this.abortar = false;
        this.actualizarControles();
        let enviadas = 0;
        try {
            for (const it of items) {
                if (this.abortar || this.desconectada || this.cerrada) break;
                await this.escribir(it.t + (it.enter ? '\r' : ''));
                enviadas++;
                if (items.length > 1) this.progresoEl.textContent = `Enviando ${enviadas}/${items.length}…`;
                if (it.enter) await this.esperarReposo(pausa);
            }
            if (enviadas < items.length) this.progresoEl.textContent = `Detenido (${enviadas}/${items.length} líneas enviadas)`;
            else this.progresoEl.textContent = items.length > 1 ? `Listo: ${items.length} líneas enviadas` : '';
        } catch (error) {
            this.progresoEl.textContent = `Error al enviar: ${error.message}`;
        } finally {
            this.enviando = false;
            this.actualizarControles();
        }
    }

    // Último prompt recibido
    promptActual() {
        const t = this.colaRx
            .replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '')
            .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
        const m = t.match(PROMPT_RE);
        return m ? m[1] : null;
    }

    // true si hay que enviar "end" antes
    necesitaEnd() {
        const p = this.promptActual();
        return !p || p.includes('(');
    }

    // Envía comandos asegurando antes el modo correcto:
    //   "end" si el equipo está en un submodo de configuración; "configure terminal" … "end" si son comandos de configuración
    enviarComandos(cmds, cfg = false) {
        const seq = [];
        if (this.necesitaEnd()) seq.push('end');
        if (cfg) seq.push('configure terminal', ...cmds, 'end');
        else seq.push(...cmds);
        return this.enviarItems(seq.map((t) => ({ t, enter: true })));
    }

    //  Copiar y pegar
    async copiarSeleccion() {
        const t = this.term.getSelection();
        if (!t) { this.progresoEl.textContent = 'Selecciona texto en la terminal con el mouse.'; return; }
        try {
            await navigator.clipboard.writeText(t);
            this.progresoEl.textContent = 'Copiado al portapapeles.';
        } catch {
            this.progresoEl.textContent = 'No se pudo copiar (permiso del navegador denegado).';
        }
    }

    async pegarDesdePortapapeles() {
        try {
            this.pegarTexto(await navigator.clipboard.readText());
        } catch {
            this.progresoEl.textContent = 'No se pudo leer el portapapeles. Usa Ctrl+V dentro de la terminal.';
        }
    }

    pegarTexto(texto) {
        if (!this.writer || this.capture || this.enviando || this.desconectada) return;
        const lineas = texto.replace(/\r\n?/g, '\n').split('\n');
        const items = lineas
            .map((t, i) => ({ t, enter: i < lineas.length - 1 }))
            .filter((it) => it.t || it.enter);
        if (!items.length) return;
        if (items.length > 10 && !confirm(`Se enviarán ${items.length} líneas al equipo «${this.nombre}». ¿Continuar?`)) return;
        this.enviarItems(items);
    }

    // Script de comandos (.txt)
    async cargarArchivo() {
        if (esLab()) { this.archivoEl.value = ''; return; }
        const f = this.archivoEl.files[0];
        this.archivoEl.value = '';
        if (!f) return;
        if (f.size > 1000000) { this.progresoEl.textContent = 'El archivo es demasiado grande (máx. 1 MB).'; return; }
        this.scriptEl.value = await f.text();
        this.progresoEl.textContent = `Cargado: ${f.name}`;
        this.actualizarControles();
        if (this.chkAuto.checked) this.enviarScript();
    }

    enviarScript() {
        if (esLab()) return;
        if (!this.writer || this.capture || this.enviando || this.desconectada) return;
        let lineas = this.scriptEl.value.replace(/\r\n?/g, '\n').split('\n').map((l) => l.replace(/\s+$/, ''));
        if (this.chkOmitir.checked) lineas = lineas.filter((l) => l.trim() && !l.trim().startsWith('!'));
        while (lineas.length && !lineas[lineas.length - 1].trim()) lineas.pop();
        if (!lineas.length) { this.progresoEl.textContent = 'El script no tiene comandos.'; return; }
        if (!confirm(`Se enviarán ${lineas.length} líneas al equipo «${this.nombre}». ¿Continuar?`)) return;
        this.mostrarVista('cli');
        this.enviarItems(lineas.map((t) => ({ t, enter: true })));
    }

    // Exportar back-up (show running-config -> PDF) 
    async exportarBackup() {
        if (!this.writer || this.capture || this.enviando || this.escaneando || this.desconectada || this.cerrada) return;
        this.escaneando = true;                       // bloquea el resto de las acciones mientras dura
        this.setEstado('Exportando back-up…', 'trabajando');
        this.progresoEl.textContent = '';
        this.capture = { buffer: '', waiter: null, cancel: null };
        this.actualizarControles();
        try {
            const prompt = await this.prepararSesion();
            await this.ejecutar('terminal length 0');
            const bruto = await this.ejecutar('show running-config', 180000);
            const texto = aTextoPlano(bruto);
            if (!texto.trim()) throw new Error('El equipo no devolvió la configuración');

            const host = prompt.replace(/[>#]$/, '');
            const ahora = new Date();
            const p = (n) => String(n).padStart(2, '0');
            const fecha = `${ahora.getFullYear()}-${p(ahora.getMonth() + 1)}-${p(ahora.getDate())}-${p(ahora.getHours())}-${p(ahora.getMinutes())}`;
            const nombreArchivo = `${host.replace(/\s+/g, '-').replace(/[^\w.\-]/g, '')}-${fecha}.pdf`;

            const d = this.dispositivo;
            const cabecera = [
                `Back-up de configuración: ${host}`,
                `Fecha: ${ahora.toLocaleString('es-CL')}`,
                `Comando: show running-config`
            ];
            if (d) cabecera.push(`Modelo: ${d.modelo} | IOS: ${d.ios} | Serie: ${d.serie}`);
            descargarBlob(generarPDF(`Back-up - ${host}`, cabecera, texto), nombreArchivo);
            this.setEstado(`Back-up exportado: ${host}`, 'ok');
            this.progresoEl.textContent = `Back-up guardado: ${nombreArchivo}`;
        } catch (error) {
            if (!this.cerrada && !this.desconectada) {
                this.setEstado('No se pudo exportar el back-up', 'error');
                this.progresoEl.textContent = `Back-up: ${error.message}`;
            }
        } finally {
            this.capture = null;
            this.escaneando = false;
            if (!this.cerrada && !this.desconectada) {
                this.actualizarControles();
                try { await this.escribir('\r'); } catch { }
            }
        }
    }

    //  Guardar sesión
    guardarSesion(formato) {
        if (formato === 'rtf' && esLab()) return;
        const texto = aTextoPlano(this.registro);
        if (!texto.trim()) { this.progresoEl.textContent = 'Aún no hay contenido que guardar.'; return; }
        const ahora = new Date();
        const d = this.dispositivo;
        const cabecera = [
            `Sesión: ${this.nombre}`,
            `Fecha: ${ahora.toLocaleString('es-CL')}`,
            `Conexión: ${this.descripcionConfig()}`
        ];
        if (d) cabecera.push(`Equipo: ${d.hostname} | Modelo: ${d.modelo} | IOS: ${d.ios} | Serie: ${d.serie}`);
        const p = (n) => String(n).padStart(2, '0');
        const sello = `${ahora.getFullYear()}${p(ahora.getMonth() + 1)}${p(ahora.getDate())}_${p(ahora.getHours())}${p(ahora.getMinutes())}`;
        const base = `${this.nombre.replace(/[^\w\-.]+/g, '_')}_${sello}`;
        const titulo = `Sesion de consola - ${this.nombre}`;
        if (formato === 'pdf') descargarBlob(generarPDF(titulo, cabecera, texto), `${base}.pdf`);
        else descargarBlob(generarRTF(titulo, cabecera, texto), `${base}.rtf`);
        this.progresoEl.textContent = `Sesión guardada (${formato.toUpperCase()}).`;
    }

    // Panel "Equipo" 
    renderEquipo(d) {
        const info = [
            ['Hostname', d.hostname], ['Modelo', d.modelo], ['Versión IOS', d.ios],
            ['Imagen', d.imagen], ['Tiempo activo', d.uptime], ['N° de serie', d.serie],
            ['Tipo de equipo', { router: 'Router', switch: 'Switch' }[d.tipo] || 'No identificado'],
            ['Memoria', d.memoria], ['Config register', d.configRegister]
        ];
        const claseEstado = (p) => (p.estado === 'up' && p.protocolo === 'up' ? 'ok'
            : p.estado === 'administratively down' ? 'off' : 'down');

        this.panelEl.innerHTML = `
            <section>
                <h3>Información general</h3>
                <dl class="info">${info.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
                ${d.resumenPuertos.length ? `<p class="resumen">${d.resumenPuertos.map((p) => `${esc(p.cantidad)} × ${esc(p.tipo)}`).join(' &nbsp;|&nbsp; ')}</p>` : ''}
            </section>
            <section>
                <h3>Módulos (show inventory)</h3>
                ${d.modulos.length ? `
                <table>
                    <tr><th>Nombre</th><th>Descripción</th><th>PID</th><th>VID</th><th>Serie</th></tr>
                    ${d.modulos.map((m) => `<tr><td>${esc(m.nombre)}</td><td>${esc(m.descripcion)}</td><td>${esc(m.pid)}</td><td>${esc(m.vid)}</td><td>${esc(m.serie)}</td></tr>`).join('')}
                </table>` : '<p class="vacio">El equipo no devolvió inventario.</p>'}
            </section>
            <section>
                <h3>Puertos (show ip interface brief)</h3>
                ${d.puertos.length ? `
                <table>
                    <tr><th>Interfaz</th><th>IP</th><th>Estado</th><th>Protocolo</th></tr>
                    ${d.puertos.map((p) => `<tr><td>${esc(p.nombre)}</td><td>${esc(p.ip)}</td><td><span class="badge ${claseEstado(p)}">${esc(p.estado)}</span></td><td>${esc(p.protocolo)}</td></tr>`).join('')}
                </table>` : '<p class="vacio">No se pudieron leer las interfaces.</p>'}
            </section>
            <details>
                <summary>Ver salida cruda de los comandos</summary>
                <pre>${esc(d.crudo.version)}\n\n${esc(d.crudo.inventory)}\n\n${esc(d.crudo.interfaces)}</pre>
            </details>`;
    }
}

//  Gestión de pestañas
const sesiones = [];
let activa = null;
let contador = 0;

function setEstadoGlobal(texto, tipo = '') {
    estadoGlobalEl.textContent = texto;
    estadoGlobalEl.className = 'estado ' + tipo;
}

function actualizarVacio() {
    sinSesionesEl.hidden = sesiones.length > 0;
}

function activarSesion(s) {
    activa = s;
    sesiones.forEach((x) => {
        x.root.hidden = x !== s;
        x.tabEl.classList.toggle('activa', x === s);
        x.tabEl.setAttribute('aria-selected', String(x === s));
    });
    s.mostrarVista(s.vistaActual);   // refresca xterm si corresponde
}

async function quitarSesion(s) {
    const idx = sesiones.indexOf(s);
    if (idx === -1) return;
    sesiones.splice(idx, 1);
    s.tabEl.remove();
    s.root.remove();
    if (activa === s) {
        activa = null;
        const siguiente = sesiones[Math.max(0, idx - 1)];
        if (siguiente) activarSesion(siguiente);
    }
    actualizarVacio();
    await s.cerrar();
}

//  Modo profesional / laboratorio
function habilitarToolbar(on) {
    toolbarEl.querySelectorAll('select, input, button').forEach((el) => (el.disabled = !on));
    toolbarEl.classList.toggle('bloqueada', !on);
}

function reducirBarraModos() {
    modoBarraEl.classList.add('reducida');
}

function establecerModo(nuevo) {
    if (modo === nuevo) return;
    if (sesiones.length && !confirm('Hay equipos conectados. Cambiar de modo afecta a todas las pestañas. ¿Continuar?')) return;
    modo = nuevo;
    document.body.classList.toggle('modo-lab', esLab());
    btnModoPro.classList.toggle('activo', modo === 'profesional');
    btnModoLab.classList.toggle('activo', esLab());
    btnModoPro.setAttribute('aria-pressed', String(modo === 'profesional'));
    btnModoLab.setAttribute('aria-pressed', String(esLab()));
    modoAyudaEl.hidden = true;
    habilitarToolbar(true);
    sesiones.forEach((s) => s.actualizarControles());
}

btnModoPro.addEventListener('click', () => establecerModo('profesional'));
btnModoLab.addEventListener('click', () => establecerModo('laboratorio'));
habilitarToolbar(false);   // hasta elegir un modo no se puede agregar equipos

btnAdd.addEventListener('click', async () => {
    if (!modo) {
        setEstadoGlobal('Elige primero un modo de trabajo.', 'error');
        return;
    }
    if (!('serial' in navigator)) {
        setEstadoGlobal(mensajeSinSerial(), 'error');
        return;
    }

    let port;
    try {
        port = await navigator.serial.requestPort();   // el usuario elige el puerto COM
    } catch {
        return;                                         // canceló el selector
    }

    const existente = sesiones.find((x) => x.port === port);
    if (existente) {
        activarSesion(existente);
        setEstadoGlobal('Ese puerto ya tiene una pestaña abierta.', 'error');
        return;
    }

    setEstadoGlobal('');
    const flujoElegido = flowControlSelect.value;
    const config = {
        baudRate: parseInt(baudRateSelect.value, 10),
        dataBits: parseInt(dataBitsSelect.value, 10),
        stopBits: parseInt(stopBitsSelect.value, 10),
        parity: paritySelect.value,
        flujo: flujoElegido
    };
    const s = new SesionSerial(port, config, enablePassInput.value, ++contador);
    sesiones.push(s);
    actualizarVacio();
    activarSesion(s);

    try {
        await s.abrir();
    } catch (error) {
        // Si no se pudo abrir el puerto, se descarta la pestaña
        if (!s.abierta) {
            await quitarSesion(s);
            setEstadoGlobal(`No se pudo abrir el puerto: ${error.message}`, 'error');
        }
    }
});

// Un cable USB retirado solo afecta a su propia pestaña
if ('serial' in navigator) {
    navigator.serial.addEventListener('disconnect', (e) => {
        const s = sesiones.find((x) => x.port === e.target);
        if (s) s.perdioConexion();
    });
} else {
    setEstadoGlobal(mensajeSinSerial(), 'error');
}

actualizarVacio();

// ===== Tema claro / oscuro (claro por defecto; la elección se recuerda en este navegador) =====
const btnTema = $('btnTema');
function aplicarTema(oscuro, guardar) {
    document.documentElement.classList.toggle('tema-oscuro', oscuro);
    btnTema.textContent = oscuro ? '☀ Modo claro' : '☾ Modo oscuro';
    btnTema.title = oscuro ? 'Volver al tema claro' : 'Cambiar al tema oscuro';
    if (guardar) { try { localStorage.setItem('tema', oscuro ? 'oscuro' : 'claro'); } catch { } }
}
aplicarTema(document.documentElement.classList.contains('tema-oscuro'), false);
btnTema.addEventListener('click', () => aplicarTema(!document.documentElement.classList.contains('tema-oscuro'), true));
