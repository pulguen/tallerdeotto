import React from 'react';
import { Link } from 'react-router-dom';
import { Container, Nav, Navbar, NavDropdown } from 'react-bootstrap';
import logo from '../../../assets/logoheader.png';
import { SERVICIOS_DESTACADOS_DEFAULT } from '../../../features/Home/ServiciosDestacados/ServiciosDestacadosData';
import { useAuth } from '../../../context/useAuth';
import { useCart } from '../../../context/useCart';
import './Navbar.css';

const CustomNavbar = () => {
  const { user, loading, logout, access } = useAuth();
  const { cartCount, openCart } = useCart();

  return (
    <Navbar bg="dark" variant="dark" expand="lg" collapseOnSelect>
      <Container className="position-relative">
        <Navbar.Toggle label="Abrir o cerrar menú" aria-controls="responsive-navbar-nav" className="icono-menu">
          <div className="contenedor-icon-menu">
            <span className="icon-menu1"></span>
            <span className="icon-menu2"></span>
            <span className="icon-menu3"></span>
          </div>
        </Navbar.Toggle>

        <Navbar.Brand href="/" className="mx-auto logo">
          <img src={logo} alt="Taller de Otto Logo" height="30" />
        </Navbar.Brand>

        <button
          type="button"
          className="navbar-cart-trigger order-lg-last"
          onClick={openCart}
          aria-label={`Abrir carrito con ${cartCount} productos`}
        >
          <div className="contenedor-carrito" aria-label={`Carrito (${cartCount})`}>
            <i className="fa-solid fa-bag-shopping" aria-hidden="true" />
            <span className="cart-badge">{cartCount}</span>
          </div>
        </button>

        <Navbar.Collapse id="responsive-navbar-nav">
          <Nav className="me-auto">
            <Nav.Link href="/" className="text-white">Inicio</Nav.Link>
            <Nav.Link as={Link} to="/#tienda" eventKey="tienda" className="text-white">Tienda</Nav.Link>

            <NavDropdown title="Servicios" id="servicios-nav-dropdown" className="text-white">
              {SERVICIOS_DESTACADOS_DEFAULT.map((service) => (
                <NavDropdown.Item key={service.id} href={service.link}>
                  {service.title}
                </NavDropdown.Item>
              ))}
            </NavDropdown>

            <Nav.Link href="/portafolio" className="text-white">Portafolio</Nav.Link>
            <Nav.Link as={Link} to="/#contacto" eventKey="contacto" className="text-white">Contacto</Nav.Link>

            <NavDropdown title="Productos" id="basic-nav-dropdown" className="text-white">
              <NavDropdown.Item as={Link} to="/#tienda" eventKey="tienda">Remeras</NavDropdown.Item>
              <NavDropdown.Divider />
              <NavDropdown.Header>Consultar por WhatsApp</NavDropdown.Header>
              {['Buzos', 'Camperas', 'Gorras', 'Pilusos', 'Rockys', 'Insumos'].map(producto => (
                <NavDropdown.Item
                  key={producto}
                  href={`https://wa.me/5491123321006?text=${encodeURIComponent(`Hola, quisiera consultar por ${producto.toLowerCase()}.`)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  {producto}
                </NavDropdown.Item>
              ))}
            </NavDropdown>
            {!loading && user && (
              <NavDropdown title="Cuenta" id="cuenta-nav-dropdown">
                {access.canManageMessages && (
                  <NavDropdown.Item as={Link} to={access.home} eventKey="control">
                    {access.isAdmin ? 'Control' : 'Mensajes'}
                  </NavDropdown.Item>
                )}
                <NavDropdown.Item as="button" onClick={logout} eventKey="logout">
                  Cerrar sesión
                </NavDropdown.Item>
              </NavDropdown>
            )}
          </Nav>
        </Navbar.Collapse>
      </Container>
    </Navbar>
  );
};

export default CustomNavbar;
