# Contributing to Alertas Portfolio Reporting

Thank you for your interest in contributing! This document provides guidelines and information for contributors.

## Code of Conduct

By participating in this project, you agree to abide by our Code of Conduct. Please treat all community members with respect.

## How to Contribute

### Reporting Issues

1. Check existing issues to avoid duplicates
2. Use the issue template when available
3. Provide clear reproduction steps
4. Include environment information
5. Add relevant labels

### Suggesting Features

1. Open a feature request issue
2. Describe the use case and benefits
3. Provide examples or mockups if applicable
4. Discuss implementation approach

### Code Contributions

#### Setup Development Environment

1. Fork the repository
2. Clone your fork locally
3. Follow the setup instructions in README.md
4. Create a feature branch

```bash
git checkout -b feature/your-feature-name
```

#### Development Workflow

1. **Write Tests**: Add tests for new functionality
2. **Follow Code Style**: Use ESLint and Prettier
3. **Update Documentation**: Update README and inline docs
4. **Commit Standards**: Follow conventional commits

#### Code Style Guidelines

- Use TypeScript strict mode
- Follow ESLint configuration
- Use Prettier for formatting
- Write meaningful variable and function names
- Add JSDoc comments for public APIs
- Keep functions small and focused

#### Testing

```bash
# Run all tests
npm test

# Run tests in watch mode
npm run test:watch

# Run linting
npm run lint

# Format code
npm run format
```

#### Commit Message Format

We follow [Conventional Commits](https://conventionalcommits.org/):